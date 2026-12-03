//! Shared helpers for the OWM wiremock tests (`owm_provider`, `owm_route`, `owm_secrecy`).

#![allow(dead_code)] // each test binary uses a different subset

pub mod schema;

use std::num::NonZeroUsize;
use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;
use weather_api::config::OwmApiKey;
use weather_api::ratelimit::RateLimiter;
use weather_api::weather::cache::WeatherCache;
use weather_api::weather::owm::{OWM_CALL_TIMEOUT, OwmProvider};
use weather_api::weather::routes::{self, WeatherDeps};
use wiremock::matchers::{method, path, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

pub const KEY: &str = "sk-TEST-owm-key-9f3a";
pub const ONECALL_PATH: &str = "/data/3.0/onecall";
pub const AIR_PATH: &str = "/data/2.5/air_pollution";
/// No `minutely`, no `alerts` (what OWM sends for Hanoi, decision #36).
pub const ONECALL_NO_MINUTELY_ALERTS: &str = include_str!("../../fixtures/owm/onecall_night.json");
pub const ONECALL_WITH_MINUTELY: &str = include_str!("../../fixtures/owm/onecall_overcast.json");
pub const AIR_OK: &str = include_str!("../../fixtures/owm/air_ok.json");
/// OWM sends `rain: {}` (no `1h`) on current and hourly entries when nothing fell.
pub const ONECALL_EMPTY_RAIN: &str = r#"{"lat":21.03,"lon":105.85,"timezone":"Asia/Bangkok",
    "timezone_offset":25200,"current":{"dt":1796093562,"rain":{}},
    "hourly":[{"dt":1796093562,"rain":{}}],"daily":[]}"#;
pub const HANOI_URI: &str = "/v1/weather?lat=21.0285&lon=105.8542&lang=vi";

pub fn provider_for(base_url: &str, call_timeout: Duration) -> OwmProvider {
    OwmProvider::with_endpoint(OwmApiKey::new(KEY), base_url, call_timeout).unwrap()
}

/// Provider with the production per-call timeout.
pub fn provider_at(base_url: &str) -> OwmProvider {
    provider_for(base_url, OWM_CALL_TIMEOUT)
}

pub fn json_reply(body: &'static str) -> ResponseTemplate {
    ResponseTemplate::new(200).set_body_raw(body, "application/json")
}

/// Mounts a GET `route_path` reply that only matches when the request carries the API key.
pub async fn mount(server: &MockServer, route_path: &str, reply: ResponseTemplate) {
    Mock::given(method("GET"))
        .and(path(route_path))
        .and(query_param("appid", KEY))
        .respond_with(reply)
        .mount(server)
        .await;
}

/// Full weather router over `provider`, with the given outer backstop timeout.
pub fn weather_app(provider: OwmProvider, upstream_timeout: Duration) -> Router {
    Router::new().nest(
        "/v1",
        routes::router(WeatherDeps {
            provider: Arc::new(provider),
            cache: Arc::new(
                WeatherCache::new(Duration::from_secs(600))
                    .with_max_entries(NonZeroUsize::new(100).unwrap()),
            ),
            upstream_timeout,
            limiter: RateLimiter::default(),
        }),
    )
}

pub async fn get_weather(app: Router, uri: &str) -> (StatusCode, Value) {
    let request = Request::get(uri).body(Body::empty()).unwrap();
    let response = app.oneshot(request).await.unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&bytes).unwrap())
}
