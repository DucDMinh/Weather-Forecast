//! `WeatherProvider` trait + `FixtureProvider` (demo without an OWM key, decision 1) +
//! `provider_from_env()` that picks the implementation from `WEATHER_PROVIDER`.

use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use crate::config::{OwmApiKey, WeatherProviderKind};
use crate::weather::model::{AirPollutionRaw, OneCallRaw, WeatherResponse};
use crate::weather::normalize::normalize;
use crate::weather::owm::OwmProvider;

/// Boxed future so `WeatherProvider` stays dyn-compatible (`Arc<dyn WeatherProvider>` in state).
pub type ProviderFuture<'a> =
    Pin<Box<dyn Future<Output = Result<WeatherResponse, ProviderError>> + Send + 'a>>;

/// Source of normalized weather for a location.
pub trait WeatherProvider: Send + Sync {
    /// `lat`/`lon` are the (rounded) request coordinates; `lang` is the app language code
    /// (`en`, `vi`, `zh`, …) — implementations map it to the upstream code via [`owm_lang`].
    fn fetch<'a>(&'a self, lat: f64, lon: f64, lang: &'a str) -> ProviderFuture<'a>;
}

/// Upstream failure, mapped by the route to 503 `quota_exceeded` (`Quota`) or
/// `upstream_unavailable` (everything else) — API_SPEC §3.2.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ProviderError {
    #[error("weather upstream failed: {0}")]
    Upstream(String),
    #[error("weather upstream quota exceeded")]
    Quota,
    #[error("weather upstream timed out")]
    Timeout,
}

/// Startup failure building the configured provider.
#[derive(Debug, thiserror::Error)]
pub enum ProviderInitError {
    #[error("WEATHER_PROVIDER=owm needs OWM_API_KEY to be set")]
    OwmApiKeyMissing,
    #[error("bundled weather fixture is invalid JSON: {0}")]
    InvalidFixture(#[from] serde_json::Error),
    #[error("failed to build the OWM HTTP client: {0}")]
    HttpClient(#[from] reqwest::Error),
}

/// Builds the provider selected by `WEATHER_PROVIDER` (already parsed by `Config::from_env`).
/// `api_key` is only used by `Owm`; `Config::from_lookup` already guarantees it is present then.
pub fn provider_from_env(
    kind: WeatherProviderKind,
    api_key: Option<OwmApiKey>,
) -> Result<Arc<dyn WeatherProvider>, ProviderInitError> {
    match (kind, api_key) {
        (WeatherProviderKind::Fixture, _) => Ok(Arc::new(FixtureProvider::new()?)),
        (WeatherProviderKind::Owm, Some(key)) => Ok(Arc::new(OwmProvider::new(key)?)),
        (WeatherProviderKind::Owm, None) => Err(ProviderInitError::OwmApiKeyMissing),
    }
}

/// App language -> OWM `lang` parameter (API_SPEC §3.1): only `zh` differs.
pub fn owm_lang(app_lang: &str) -> &str {
    match app_lang {
        "zh" => "zh_cn",
        other => other,
    }
}

const ONE_HOUR_SECS: i64 = 3600;

/// One bundled weather scenario.
#[derive(Debug, Clone)]
struct FixtureScenario {
    onecall: OneCallRaw,
    /// `false` simulates a failed Air Pollution call (`air: null`).
    with_air: bool,
}

/// Serves bundled OWM fixtures so the demo runs without an OWM key. Deterministic per rounded
/// location, and time-shifted so the data looks live. Ignores `lang` (fixture text is English).
#[derive(Debug, Clone)]
pub struct FixtureProvider {
    scenarios: Vec<FixtureScenario>,
    air: AirPollutionRaw,
}

impl FixtureProvider {
    /// Parses the bundled fixtures once; fails only if a fixture file is malformed.
    pub fn new() -> Result<Self, serde_json::Error> {
        let scenario = |json: &str, with_air: bool| -> Result<FixtureScenario, serde_json::Error> {
            Ok(FixtureScenario {
                onecall: serde_json::from_str(json)?,
                with_air,
            })
        };
        Ok(Self {
            scenarios: vec![
                scenario(
                    include_str!("../../fixtures/owm/onecall_sun_alerts.json"),
                    true,
                )?,
                scenario(include_str!("../../fixtures/owm/onecall_rain.json"), true)?,
                scenario(include_str!("../../fixtures/owm/onecall_night.json"), true)?,
                scenario(
                    include_str!("../../fixtures/owm/onecall_overcast.json"),
                    false,
                )?,
            ],
            air: serde_json::from_str(include_str!("../../fixtures/owm/air_ok.json"))?,
        })
    }

    /// Normalized fixture payload for `lat`/`lon` as if fetched at unix second `now`. Pure.
    pub fn snapshot(&self, lat: f64, lon: f64, now: i64) -> WeatherResponse {
        let scenario = &self.scenarios[scenario_index(lat, lon, self.scenarios.len())];
        let air = scenario.with_air.then(|| self.air.clone());
        let mut payload = normalize(scenario.onecall.clone(), air, now);
        payload.lat = round_2dp(lat);
        payload.lon = round_2dp(lon);
        let delta = hour_aligned_shift(payload.current.dt, now);
        shift_timestamps(&mut payload, delta);
        payload
    }
}

/// Current UNIX time in seconds (std only; chrono dropped — RUSTSEC-2026-0543 unmaintained).
pub fn unix_now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| i64::try_from(d.as_secs()).unwrap_or(i64::MAX))
}

impl WeatherProvider for FixtureProvider {
    fn fetch<'a>(&'a self, lat: f64, lon: f64, _lang: &'a str) -> ProviderFuture<'a> {
        let payload = self.snapshot(lat, lon, unix_now());
        Box::pin(async move { Ok(payload) })
    }
}

/// Rounds to 2 decimals, the cache-key precision (API_SPEC §3.2). Shared by every provider.
pub fn round_2dp(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

/// Stable scenario pick from the rounded coordinates (integer math: identical across runs and
/// Rust versions, unlike `DefaultHasher`). Different places usually get different weather.
fn scenario_index(lat: f64, lon: f64, scenario_count: usize) -> usize {
    let lat_centi = (lat * 100.0).round() as i64;
    let lon_centi = (lon * 100.0).round() as i64;
    (lat_centi * 31 + lon_centi).rem_euclid(scenario_count as i64) as usize
}

/// Shift that moves `fixture_dt` to within ±30 min of `now`, rounded to whole hours so
/// `hourly[].dt` stays on the hour.
fn hour_aligned_shift(fixture_dt: i64, now: i64) -> i64 {
    (now - fixture_dt + ONE_HOUR_SECS / 2).div_euclid(ONE_HOUR_SECS) * ONE_HOUR_SECS
}

/// Adds `delta` to every data timestamp. Only shifts present values, so an absent field
/// (e.g. a dropped `moonrise: 0`) never turns into a fake time. `fetched_at` is not touched.
fn shift_timestamps(payload: &mut WeatherResponse, delta: i64) {
    let shift = |ts: &mut Option<i64>| {
        if let Some(t) = ts {
            *t += delta;
        }
    };
    let current = &mut payload.current;
    current.dt += delta;
    shift(&mut current.sunrise);
    shift(&mut current.sunset);
    for minute in payload.minutely.iter_mut().flatten() {
        minute.dt += delta;
    }
    for hour in &mut payload.hourly {
        hour.dt += delta;
    }
    for day in &mut payload.daily {
        day.dt += delta;
        shift(&mut day.sunrise);
        shift(&mut day.sunset);
        shift(&mut day.moonrise);
        shift(&mut day.moonset);
    }
    for alert in payload.alerts.iter_mut().flatten() {
        shift(&mut alert.start);
        shift(&mut alert.end);
    }
    if let Some(air) = &mut payload.air {
        shift(&mut air.dt);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: i64 = 1_830_000_000;

    fn provider() -> FixtureProvider {
        FixtureProvider::new().expect("bundled fixtures parse")
    }

    #[test]
    fn owm_lang_maps_zh_and_keeps_other_codes() {
        assert_eq!(owm_lang("zh"), "zh_cn");
        for code in ["en", "vi", "id", "hi", "ru", "ja", "pt", "es"] {
            assert_eq!(owm_lang(code), code);
        }
    }

    #[test]
    fn owm_kind_without_key_fails_naming_the_variable() {
        let err = provider_from_env(WeatherProviderKind::Owm, None)
            .err()
            .expect("owm needs a key");
        assert!(matches!(err, ProviderInitError::OwmApiKeyMissing));
        assert!(err.to_string().contains("OWM_API_KEY"), "{err}");
    }

    #[test]
    fn owm_kind_with_key_builds_a_provider() {
        let key = Some(OwmApiKey::new("test-key"));
        assert!(provider_from_env(WeatherProviderKind::Owm, key).is_ok());
    }

    #[test]
    fn fixture_kind_builds_a_provider() {
        assert!(provider_from_env(WeatherProviderKind::Fixture, None).is_ok());
    }

    #[test]
    fn scenario_is_deterministic_and_varies_by_location() {
        assert_eq!(
            scenario_index(21.0285, 105.8542, 4),
            scenario_index(21.03, 105.85, 4),
            "same rounded coords -> same scenario"
        );
        // Neighbouring 0.01° cells (incl. negative coords) cycle through every scenario.
        for (lat, lon) in [(21.03, 105.85), (-33.87, -70.66)] {
            let picked: std::collections::HashSet<usize> = (0..4)
                .map(|step| scenario_index(lat, lon + f64::from(step) * 0.01, 4))
                .collect();
            assert_eq!(picked.len(), 4, "({lat}, {lon}) neighbours: {picked:?}");
        }
        // Different cities get different weather.
        assert_ne!(
            scenario_index(21.03, 105.85, 4),
            scenario_index(10.82, 106.63, 4)
        );
    }

    #[test]
    fn snapshot_looks_live_and_keeps_hourly_on_the_hour() {
        let payload = provider().snapshot(21.0285, 105.8542, NOW);
        assert!((payload.current.dt - NOW).abs() <= ONE_HOUR_SECS / 2);
        assert_eq!(payload.fetched_at, NOW);
        assert!(!payload.stale);
        assert_eq!((payload.lat, payload.lon), (21.03, 105.85));
        for pair in payload.hourly.windows(2) {
            assert_eq!(pair[1].dt - pair[0].dt, ONE_HOUR_SECS);
        }
        assert_eq!(payload.hourly[0].dt.rem_euclid(ONE_HOUR_SECS), 0);
    }

    #[test]
    fn shift_moves_every_present_timestamp_and_skips_absent_ones() {
        let fixture = provider();
        // Night scenario has a day without moonrise (OWM `0` -> absent after normalize).
        let night = &fixture.scenarios[2];
        let original = normalize(night.onecall.clone(), Some(fixture.air.clone()), 0);
        let mut shifted = original.clone();
        shift_timestamps(&mut shifted, 7200);

        assert_eq!(shifted.current.dt, original.current.dt + 7200);
        assert_eq!(
            shifted.current.sunrise.map(|t| t - 7200),
            original.current.sunrise
        );
        for (after, before) in shifted.daily.iter().zip(&original.daily) {
            assert_eq!(after.dt, before.dt + 7200);
            assert_eq!(after.moonrise.map(|t| t - 7200), before.moonrise);
            assert_eq!(after.moonset.map(|t| t - 7200), before.moonset);
        }
        assert!(shifted.daily.iter().any(|day| day.moonrise.is_none()));
        assert_eq!(
            shifted.air.as_ref().and_then(|a| a.dt),
            original.air.as_ref().and_then(|a| a.dt).map(|t| t + 7200)
        );
        assert_eq!(shifted.fetched_at, original.fetched_at);
    }

    #[test]
    fn overcast_scenario_has_null_air_and_others_have_air() {
        let fixture = provider();
        for (index, scenario) in fixture.scenarios.iter().enumerate() {
            let air = scenario.with_air.then(|| fixture.air.clone());
            let payload = normalize(scenario.onecall.clone(), air, NOW);
            assert_eq!(payload.air.is_some(), index != 3, "scenario {index}");
        }
    }
}
