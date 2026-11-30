//! `GET /v1/weather` (R-02, R-03, R-04, R-10) through real Axum routers: a scripted mock
//! provider for cache/stale/error paths, and the full `app()` (fixture provider) for the
//! rate-limit scope and the payload contract.

use std::collections::VecDeque;
use std::net::SocketAddr;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode, header};
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;
use weather_api::config::Config;
use weather_api::ratelimit::{INSTALL_ID_HEADER, RateLimiter};
use weather_api::weather::provider::{
    FixtureProvider, ProviderError, ProviderFuture, WeatherProvider, unix_now,
};
use weather_api::weather::routes::{self, WeatherDeps};

const TTL: Duration = Duration::from_secs(600);
const FAST_TIMEOUT: Duration = Duration::from_millis(50);
const HANOI: &str = "/v1/weather?lat=21.0285&lon=105.8542&lang=vi";

/// Snapshot time of the mock payloads: about a year ahead of the real clock, so a response
/// carrying it proves the route did not stamp `fetched_at` itself.
const MOCK_FETCHED_AT: i64 = 1_830_000_000;

/// One scripted upstream answer and how long it takes.
type Step = (Result<(), ProviderError>, Duration);

/// Mock upstream: counts calls, records the arguments, and answers from a script
/// (instant `Ok` once the script runs out).
struct ScriptedProvider {
    calls: AtomicUsize,
    requests: Mutex<Vec<(f64, f64, String)>>,
    script: Mutex<VecDeque<Step>>,
    fixture: FixtureProvider,
}

impl ScriptedProvider {
    fn new(script: Vec<Step>) -> Arc<Self> {
        Arc::new(Self {
            calls: AtomicUsize::new(0),
            requests: Mutex::new(Vec::new()),
            script: Mutex::new(script.into()),
            fixture: FixtureProvider::new().expect("bundled fixtures parse"),
        })
    }

    fn healthy() -> Arc<Self> {
        Self::new(Vec::new())
    }

    fn failing(error: ProviderError) -> Arc<Self> {
        Self::new(vec![(Err(error), Duration::ZERO)])
    }

    fn calls(&self) -> usize {
        self.calls.load(Ordering::SeqCst)
    }
}

impl WeatherProvider for ScriptedProvider {
    fn fetch<'a>(&'a self, lat: f64, lon: f64, lang: &'a str) -> ProviderFuture<'a> {
        self.calls.fetch_add(1, Ordering::SeqCst);
        self.requests
            .lock()
            .unwrap()
            .push((lat, lon, lang.to_owned()));
        let (outcome, delay) = self
            .script
            .lock()
            .unwrap()
            .pop_front()
            .unwrap_or((Ok(()), Duration::ZERO));
        let result = outcome.map(|()| self.fixture.snapshot(lat, lon, MOCK_FETCHED_AT));
        Box::pin(async move {
            tokio::time::sleep(delay).await;
            result
        })
    }
}

fn weather_app(
    provider: &Arc<ScriptedProvider>,
    cache_ttl: Duration,
    limiter: RateLimiter,
) -> Router {
    let provider: Arc<dyn WeatherProvider> = provider.clone();
    Router::new().nest(
        "/v1",
        routes::router(WeatherDeps {
            provider,
            cache_ttl,
            upstream_timeout: FAST_TIMEOUT,
            limiter,
        }),
    )
}

fn full_app() -> Router {
    let config = Config::from_lookup(|name| match name {
        "GEONAMES_PATH" => Some("tests/fixtures/cities_sample.txt".to_owned()),
        _ => None,
    })
    .expect("test config is valid");
    weather_api::app(&config).expect("app builds")
}

fn get(uri: &str) -> Request<Body> {
    Request::get(uri).body(Body::empty()).unwrap()
}

fn get_with_install(uri: &str, install_id: &str) -> Request<Body> {
    Request::get(uri)
        .header(INSTALL_ID_HEADER, install_id)
        .body(Body::empty())
        .unwrap()
}

fn get_from_ip(uri: &str, ip: &str) -> Request<Body> {
    let mut req = get(uri);
    let addr: SocketAddr = format!("{ip}:5000").parse().unwrap();
    req.extensions_mut().insert(ConnectInfo(addr));
    req
}

/// Sends on a clone of `app`, so all requests of one test share the same limiter and cache.
async fn send(app: &Router, req: Request<Body>) -> (StatusCode, Value) {
    let response = app.clone().oneshot(req).await.unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let body = serde_json::from_slice(&bytes).unwrap_or(Value::Null);
    (status, body)
}

async fn assert_error(app: &Router, uri: &str, status: StatusCode, code: &str) {
    let (actual, body) = send(app, get(uri)).await;
    assert_eq!(actual, status, "{uri}: {body}");
    assert_eq!(body["error"]["code"], code, "{uri}: {body}");
    assert!(body["error"]["message"].is_string(), "{uri}: {body}");
}

#[tokio::test]
async fn same_rounded_key_within_ttl_calls_provider_once() {
    let provider = ScriptedProvider::healthy();
    let app = weather_app(&provider, TTL, RateLimiter::default());

    let (first_status, first) = send(&app, get(HANOI)).await;
    let (second_status, second) =
        send(&app, get("/v1/weather?lat=21.0301&lon=105.8499&lang=vi")).await;

    assert_eq!(
        (first_status, second_status),
        (StatusCode::OK, StatusCode::OK)
    );
    assert_eq!(
        provider.calls(),
        1,
        "R-03: same rounded key -> 1 upstream call"
    );
    // Upstream is asked for the rounded key coordinates, and the response echoes them.
    assert_eq!(
        provider.requests.lock().unwrap()[0],
        (21.03, 105.85, "vi".to_owned())
    );
    for body in [&first, &second] {
        assert_eq!(
            (body["lat"].as_f64(), body["lon"].as_f64()),
            (Some(21.03), Some(105.85))
        );
        assert_eq!(body["stale"], false);
    }
    assert_eq!(first, second);
    // `fetched_at` is stamped by the route when the fetch completes, not taken from upstream.
    let fetched_at = first["fetched_at"].as_i64().unwrap();
    assert_ne!(fetched_at, MOCK_FETCHED_AT);
    assert!(
        (fetched_at - unix_now()).abs() <= 5,
        "fetched_at={fetched_at}"
    );
}

#[tokio::test]
async fn other_lang_is_a_separate_cache_entry() {
    let provider = ScriptedProvider::healthy();
    let app = weather_app(&provider, TTL, RateLimiter::default());

    send(&app, get(HANOI)).await;
    send(&app, get("/v1/weather?lat=21.0285&lon=105.8542&lang=ja")).await;
    assert_eq!(provider.calls(), 2);
}

#[tokio::test]
async fn missing_or_unsupported_lang_falls_back_to_en() {
    let provider = ScriptedProvider::healthy();
    let app = weather_app(&provider, TTL, RateLimiter::default());

    for uri in [
        "/v1/weather?lat=21.03&lon=105.85",
        "/v1/weather?lat=21.03&lon=105.85&lang=fr",
        "/v1/weather?lat=21.03&lon=105.85&lang=",
        "/v1/weather?lat=21.03&lon=105.85&lang=en",
    ] {
        let (status, body) = send(&app, get(uri)).await;
        assert_eq!(status, StatusCode::OK, "{uri}: {body}");
    }
    assert_eq!(provider.calls(), 1, "all four share the `en` cache key");
    assert_eq!(provider.requests.lock().unwrap()[0].2, "en");
}

#[tokio::test]
async fn invalid_coordinates_return_400_invalid_params() {
    let provider = ScriptedProvider::healthy();
    let app = weather_app(&provider, TTL, RateLimiter::default());

    for uri in [
        "/v1/weather?lon=105.85",
        "/v1/weather?lat=21.03",
        "/v1/weather",
        "/v1/weather?lat=&lon=105.85",
        "/v1/weather?lat=abc&lon=105.85",
        "/v1/weather?lat=21.03&lon=east",
        "/v1/weather?lat=NaN&lon=105.85",
        "/v1/weather?lat=inf&lon=105.85",
        "/v1/weather?lat=21.03&lon=-infinity",
        "/v1/weather?lat=90.004&lon=105.85",
        "/v1/weather?lat=-91&lon=105.85",
        "/v1/weather?lat=21.03&lon=180.5",
        "/v1/weather?lat=21.03&lon=-181",
    ] {
        assert_error(&app, uri, StatusCode::BAD_REQUEST, "invalid_params").await;
    }
    assert_eq!(provider.calls(), 0, "invalid requests never reach upstream");
}

#[tokio::test]
async fn inclusive_coordinate_bounds_are_accepted() {
    let provider = ScriptedProvider::healthy();
    let app = weather_app(&provider, TTL, RateLimiter::default());

    for uri in ["/v1/weather?lat=90&lon=-180", "/v1/weather?lat=-90&lon=180"] {
        let (status, body) = send(&app, get(uri)).await;
        assert_eq!(status, StatusCode::OK, "{uri}: {body}");
    }
}

#[tokio::test]
async fn provider_error_with_old_entry_serves_it_as_stale() {
    let failures = [
        (Err(ProviderError::Upstream("502".into())), Duration::ZERO),
        (Err(ProviderError::Quota), Duration::ZERO),
        // Timed-out fetch: the timeout sits inside the cache closure, so stale still applies.
        (Ok(()), FAST_TIMEOUT * 10),
    ];
    for failure in failures {
        let case = format!("{failure:?}");
        // TTL 0: every request refetches, so the second one hits the scripted failure.
        let provider = ScriptedProvider::new(vec![(Ok(()), Duration::ZERO), failure]);
        let app = weather_app(&provider, Duration::ZERO, RateLimiter::default());

        let (_, fresh) = send(&app, get(HANOI)).await;
        let (status, stale) = send(&app, get(HANOI)).await;

        assert_eq!(status, StatusCode::OK, "{case}: {stale}");
        assert_eq!(provider.calls(), 2, "{case}");
        assert_eq!(stale["stale"], true, "{case}");
        // The old entry is replayed unchanged (incl. its original `fetched_at`), only flagged.
        let mut expected = fresh.clone();
        expected["stale"] = Value::Bool(true);
        assert_eq!(stale, expected, "{case}");
    }
}

#[tokio::test]
async fn provider_error_without_cache_returns_503_of_matching_kind() {
    for (error, code) in [
        (ProviderError::Quota, "quota_exceeded"),
        (
            ProviderError::Upstream("connection reset".into()),
            "upstream_unavailable",
        ),
        (ProviderError::Timeout, "upstream_unavailable"),
    ] {
        let provider = ScriptedProvider::failing(error);
        let app = weather_app(&provider, TTL, RateLimiter::default());
        assert_error(&app, HANOI, StatusCode::SERVICE_UNAVAILABLE, code).await;
    }
}

#[tokio::test]
async fn slow_provider_hits_timeout_as_upstream_unavailable() {
    let provider = ScriptedProvider::new(vec![(Ok(()), FAST_TIMEOUT * 10)]);
    let app = weather_app(&provider, TTL, RateLimiter::default());

    assert_error(
        &app,
        HANOI,
        StatusCode::SERVICE_UNAVAILABLE,
        "upstream_unavailable",
    )
    .await;
}

#[tokio::test]
async fn missing_install_id_is_limited_per_source_ip() {
    let provider = ScriptedProvider::healthy();
    let app = weather_app(&provider, TTL, RateLimiter::new(1, Duration::from_secs(60)));

    let (first, _) = send(&app, get_from_ip(HANOI, "10.0.0.1")).await;
    let (second, body) = send(&app, get_from_ip(HANOI, "10.0.0.1")).await;
    let (other_ip, _) = send(&app, get_from_ip(HANOI, "10.0.0.2")).await;

    assert_eq!(first, StatusCode::OK);
    assert_eq!(second, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(body["error"]["code"], "rate_limited");
    assert_eq!(other_ip, StatusCode::OK, "another IP has its own bucket");
}

#[tokio::test]
async fn only_weather_is_rate_limited_in_full_app() {
    let app = full_app();

    for n in 1..=60 {
        let (status, body) = send(&app, get_with_install(HANOI, "install-x")).await;
        assert_eq!(status, StatusCode::OK, "request {n}: {body}");
    }
    let (status, body) = send(&app, get_with_install(HANOI, "install-x")).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(body["error"]["code"], "rate_limited");

    let (other_install, _) = send(&app, get_with_install(HANOI, "install-y")).await;
    assert_eq!(other_install, StatusCode::OK);

    // Same exhausted install id: health and geo stay open.
    for _ in 0..65 {
        let (health, _) = send(&app, get_with_install("/healthz", "install-x")).await;
        assert_eq!(health, StatusCode::OK);
        let (geo, _) = send(&app, get_with_install("/v1/geo/countries", "install-x")).await;
        assert_eq!(geo, StatusCode::OK);
    }
}

#[tokio::test]
async fn fixture_provider_serves_normalized_contract() {
    let response = full_app()
        .oneshot(get("/v1/weather?lat=21.03&lon=105.85&lang=vi"))
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers()[header::CONTENT_TYPE], "application/json");
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let body: Value = serde_json::from_slice(&bytes).unwrap();

    assert_eq!(
        (body["lat"].as_f64(), body["lon"].as_f64()),
        (Some(21.03), Some(105.85))
    );
    assert_eq!(body["stale"], false);
    assert!(body["fetched_at"].as_i64().is_some_and(|t| t > 0));
    assert!(body["timezone"].is_string());
    assert!(body["timezone_offset"].is_i64());
    assert!(body["current"].is_object());
    assert!(!body["hourly"].as_array().unwrap().is_empty());
    assert!(!body["daily"].as_array().unwrap().is_empty());
    assert!(
        body.get("air").is_some(),
        "`air` is always present (object or null)"
    );
}
