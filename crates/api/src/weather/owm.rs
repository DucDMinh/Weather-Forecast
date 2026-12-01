//! OpenWeatherMap provider (API_SPEC §3.2, §3.4–§3.6): One Call 3.0 and Air Pollution are
//! requested in parallel, each under its own timeout. Air failure only drops `air` to `null`;
//! One Call failure is an error for the route to map.
//!
//! Secrecy: the API key travels only in the upstream query string. Errors carry no URL and no
//! key (`without_url`), so logs and 503 bodies never expose it.

use std::future::Future;
use std::time::Duration;

use reqwest::{Response, StatusCode};
use serde::de::DeserializeOwned;

use crate::config::OwmApiKey;
use crate::weather::model::{AirPollutionRaw, OneCallRaw, WeatherResponse};
use crate::weather::normalize::normalize;
use crate::weather::provider::{
    ProviderError, ProviderFuture, WeatherProvider, owm_lang, round_2dp, unix_now,
};

pub const OWM_BASE_URL: &str = "https://api.openweathermap.org";
/// Timeout for each upstream call (One Call and Air Pollution), API_SPEC §3.2.
pub const OWM_CALL_TIMEOUT: Duration = Duration::from_secs(8);

pub struct OwmProvider {
    client: reqwest::Client,
    api_key: OwmApiKey,
    base_url: String,
    call_timeout: Duration,
}

impl OwmProvider {
    /// Production provider against `api.openweathermap.org` with the 8 s per-call timeout.
    pub fn new(api_key: OwmApiKey) -> Result<Self, reqwest::Error> {
        Self::with_endpoint(api_key, OWM_BASE_URL, OWM_CALL_TIMEOUT)
    }

    /// Same provider against another host (tests point it at a mock server) and timeout.
    pub fn with_endpoint(
        api_key: OwmApiKey,
        base_url: impl Into<String>,
        call_timeout: Duration,
    ) -> Result<Self, reqwest::Error> {
        Ok(Self {
            // No redirects: the key sits in the query string and must not follow a redirect
            // to another host.
            client: reqwest::Client::builder()
                .redirect(reqwest::redirect::Policy::none())
                .build()?,
            api_key,
            base_url: base_url.into(),
            call_timeout,
        })
    }

    /// One Call (must succeed) and Air Pollution (optional) fetched concurrently.
    async fn fetch_both(
        &self,
        lat: f64,
        lon: f64,
        lang: &str,
    ) -> Result<WeatherResponse, ProviderError> {
        let (lat, lon) = (round_2dp(lat), round_2dp(lon));
        let onecall = self.timed(self.onecall(lat, lon, lang));
        let air = self.timed(self.air(lat, lon));
        let (onecall, air) = tokio::join!(onecall, air);

        let onecall = onecall?;
        let air = air
            .inspect_err(|err| tracing::warn!(error = %err, "OWM air pollution unavailable"))
            .ok();

        Ok(normalize(onecall, air, unix_now()))
    }

    /// Bounds one upstream call by the per-call timeout; expiry is `ProviderError::Timeout`.
    async fn timed<T>(
        &self,
        call: impl Future<Output = Result<T, ProviderError>>,
    ) -> Result<T, ProviderError> {
        tokio::time::timeout(self.call_timeout, call)
            .await
            .unwrap_or(Err(ProviderError::Timeout))
    }

    async fn onecall(&self, lat: f64, lon: f64, lang: &str) -> Result<OneCallRaw, ProviderError> {
        self.get_json(
            "/data/3.0/onecall",
            vec![
                ("lat", lat.to_string()),
                ("lon", lon.to_string()),
                ("units", "metric".to_owned()),
                ("lang", owm_lang(lang).to_owned()),
            ],
        )
        .await
    }

    async fn air(&self, lat: f64, lon: f64) -> Result<AirPollutionRaw, ProviderError> {
        self.get_json(
            "/data/2.5/air_pollution",
            vec![("lat", lat.to_string()), ("lon", lon.to_string())],
        )
        .await
    }

    /// GET `path` with `params` plus the API key, decoded as `T`.
    async fn get_json<T: DeserializeOwned>(
        &self,
        path: &str,
        mut params: Vec<(&'static str, String)>,
    ) -> Result<T, ProviderError> {
        params.push(("appid", self.api_key.expose().to_owned()));
        let url = format!("{}{path}", self.base_url);
        let response = self
            .client
            .get(url)
            .query(&params)
            .send()
            .await
            .map_err(transport_error)?;
        ensure_success(response)?
            .json::<T>()
            .await
            .map_err(|_| ProviderError::Upstream("unreadable response body".to_owned()))
    }
}

impl WeatherProvider for OwmProvider {
    fn fetch<'a>(&'a self, lat: f64, lon: f64, lang: &'a str) -> ProviderFuture<'a> {
        Box::pin(self.fetch_both(lat, lon, lang))
    }
}

/// `reqwest` errors embed the request URL, which carries the API key: strip it first.
fn transport_error(error: reqwest::Error) -> ProviderError {
    ProviderError::Upstream(error.without_url().to_string())
}

/// 2xx passes through. 429 is OWM quota (`Quota`); anything else is `Upstream` with only the
/// status code. 401 is logged loudly because it means the configured key is wrong.
fn ensure_success(response: Response) -> Result<Response, ProviderError> {
    let status = response.status();
    if status.is_success() {
        return Ok(response);
    }
    if status == StatusCode::TOO_MANY_REQUESTS {
        return Err(ProviderError::Quota);
    }
    if status == StatusCode::UNAUTHORIZED {
        tracing::error!("OWM rejected the configured API key (HTTP 401)");
    }
    Err(ProviderError::Upstream(format!("HTTP {}", status.as_u16())))
}
