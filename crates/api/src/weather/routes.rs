//! `GET /v1/weather` (R-02, R-03, R-04; API_SPEC §3): validate query → cache (single-flight,
//! stale fallback) → provider with an 8 s timeout. Rate limited per `X-Install-Id` / source IP.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::rejection::QueryRejection;
use axum::extract::{Query, State};
use axum::routing::get;
use axum::{Json, Router};
use serde::Deserialize;

use crate::error::{AppError, ErrorCode};
use crate::ratelimit::{RateLimiter, rate_limit};
use crate::weather::cache::{CacheKey, WeatherCache};
use crate::weather::model::WeatherResponse;
use crate::weather::provider::{ProviderError, WeatherProvider, unix_now};

/// Outer backstop for one provider fetch. It must stay above the per-call OWM timeout
/// (`owm::OWM_CALL_TIMEOUT`, 8 s): if both were 8 s, a slow Air Pollution call could hit this
/// deadline first and turn a healthy One Call into a 503 instead of `air: null`.
pub const UPSTREAM_TIMEOUT: Duration = Duration::from_secs(9);

/// App language codes accepted in `lang` (API_SPEC §3.1). Anything else falls back to `en`.
const SUPPORTED_LANGS: [&str; 9] = ["en", "vi", "id", "hi", "zh", "ru", "ja", "pt", "es"];
const FALLBACK_LANG: &str = "en";

/// Weather cache shared by `/v1/weather` and the notify cron (R-03): one entry per (cell, lang).
pub type SharedWeatherCache = Arc<WeatherCache<WeatherResponse, ProviderError>>;

/// Everything the weather route depends on. Public so tests can inject a mock provider,
/// a short timeout or a small rate limit.
pub struct WeatherDeps {
    pub provider: Arc<dyn WeatherProvider>,
    pub cache: SharedWeatherCache,
    pub upstream_timeout: Duration,
    pub limiter: RateLimiter,
}

#[derive(Clone)]
struct WeatherState {
    provider: Arc<dyn WeatherProvider>,
    cache: SharedWeatherCache,
    upstream_timeout: Duration,
}

/// `/weather` route (relative to `/v1`). The limiter is a `route_layer` so it counts only
/// requests that match this route — never `/healthz`, `/v1/geo/*` or unknown paths.
pub fn router(deps: WeatherDeps) -> Router {
    let state = WeatherState {
        provider: deps.provider,
        cache: deps.cache,
        upstream_timeout: deps.upstream_timeout,
    };
    Router::new()
        .route("/weather", get(weather))
        .route_layer(axum::middleware::from_fn_with_state(
            deps.limiter,
            rate_limit,
        ))
        .with_state(state)
}

/// Raw strings so every bad value is answered with the R-10 envelope, not Axum's plain 400.
#[derive(Deserialize)]
struct WeatherParams {
    lat: Option<String>,
    lon: Option<String>,
    lang: Option<String>,
}

async fn weather(
    State(state): State<WeatherState>,
    params: Result<Query<WeatherParams>, QueryRejection>,
) -> Result<Json<WeatherResponse>, AppError> {
    let Query(params) = params.map_err(|_| invalid_params("invalid query string"))?;
    // Validate before building the key: rounding must never pull an out-of-range value inside.
    let lat = parse_coordinate(params.lat.as_deref(), "lat", 90.0)?;
    let lon = parse_coordinate(params.lon.as_deref(), "lon", 180.0)?;
    let key = CacheKey::new(lat, lon, app_lang(params.lang.as_deref()));

    let cached = state
        .cache
        .get_or_fetch(key.clone(), || {
            fetch_fresh(state.provider.as_ref(), state.upstream_timeout, &key)
        })
        .await
        .map_err(upstream_error)?;
    let mut payload = cached.value;
    payload.stale = cached.stale;
    Ok(Json(payload))
}

/// One provider call for the key's rounded coordinates, shared by `/v1/weather` and the notify cron
/// so both fill the same cache entry with the same stamps. The timeout lives here (inside the cache
/// closure) so a timeout is recorded as a fetch error and can still be served stale.
pub async fn fetch_fresh(
    provider: &dyn WeatherProvider,
    timeout: Duration,
    key: &CacheKey,
) -> Result<WeatherResponse, ProviderError> {
    let call = provider.fetch(key.lat(), key.lon(), key.lang());
    let mut payload = tokio::time::timeout(timeout, call)
        .await
        .map_err(|_| ProviderError::Timeout)??;
    // The cache does not expose when it fetched, so the stamp is taken here (API_SPEC §3.2:
    // stale replays keep this original value).
    payload.fetched_at = unix_now();
    payload.lat = key.lat();
    payload.lon = key.lon();
    payload.stale = false;
    Ok(payload)
}

/// `value` must be present, a finite number, and within `[-limit, limit]`.
fn parse_coordinate(value: Option<&str>, name: &str, limit: f64) -> Result<f64, AppError> {
    value
        .and_then(|raw| raw.trim().parse::<f64>().ok())
        // `str::parse` accepts "NaN"/"inf"; `is_finite` rejects them.
        .filter(|degrees| degrees.is_finite() && (-limit..=limit).contains(degrees))
        .ok_or_else(|| invalid_params(format!("{name} must be a number in [-{limit}, {limit}]")))
}

/// Normalizes an app language to one of the nine supported codes (also used by the notify cron).
pub fn app_lang(lang: Option<&str>) -> &'static str {
    lang.and_then(|code| {
        SUPPORTED_LANGS
            .into_iter()
            .find(|supported| *supported == code)
    })
    .unwrap_or(FALLBACK_LANG)
}

/// Client sees a fixed message; upstream detail (status, host, body) stays in the log only.
fn upstream_error(error: ProviderError) -> AppError {
    tracing::warn!(error = %error, "weather upstream failed");
    match error {
        ProviderError::Quota => AppError::new(ErrorCode::QuotaExceeded, "weather quota exceeded"),
        ProviderError::Upstream(_) | ProviderError::Timeout => AppError::new(
            ErrorCode::UpstreamUnavailable,
            "weather service is temporarily unavailable",
        ),
    }
}

fn invalid_params(message: impl Into<String>) -> AppError {
    AppError::new(ErrorCode::InvalidParams, message)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn upstream_backstop_is_nine_seconds_and_above_one_owm_call() {
        assert_eq!(UPSTREAM_TIMEOUT, Duration::from_secs(9));
        assert!(UPSTREAM_TIMEOUT > crate::weather::owm::OWM_CALL_TIMEOUT);
    }

    #[test]
    fn lang_falls_back_to_en_unless_one_of_nine_codes() {
        for code in SUPPORTED_LANGS {
            assert_eq!(app_lang(Some(code)), code);
        }
        for other in [None, Some(""), Some("fr"), Some("VI"), Some("zh_cn")] {
            assert_eq!(app_lang(other), "en", "{other:?}");
        }
    }

    #[test]
    fn coordinate_bounds_are_inclusive_and_checked_before_rounding() {
        assert_eq!(parse_coordinate(Some("90"), "lat", 90.0).unwrap(), 90.0);
        assert_eq!(
            parse_coordinate(Some(" -180 "), "lon", 180.0).unwrap(),
            -180.0
        );
        for raw in ["90.004", "NaN", "inf", "-infinity", "", "abc"] {
            assert!(parse_coordinate(Some(raw), "lat", 90.0).is_err(), "{raw}");
        }
        assert!(parse_coordinate(None, "lat", 90.0).is_err());
    }

    #[test]
    fn upstream_detail_never_reaches_the_client_message() {
        let leaky = ProviderError::Upstream("HTTP 500 https://host/x?appid=SECRET".into());
        let error = upstream_error(leaky);
        assert_eq!(error.message, "weather service is temporarily unavailable");
        assert!(!error.message.contains("SECRET"));
        assert_eq!(
            upstream_error(ProviderError::Quota).message,
            "weather quota exceeded"
        );
    }

    #[test]
    fn quota_maps_to_quota_exceeded_and_other_errors_to_upstream_unavailable() {
        assert_eq!(
            upstream_error(ProviderError::Quota).code,
            ErrorCode::QuotaExceeded
        );
        for error in [
            ProviderError::Timeout,
            ProviderError::Upstream("502".into()),
        ] {
            assert_eq!(upstream_error(error).code, ErrorCode::UpstreamUnavailable);
        }
    }
}
