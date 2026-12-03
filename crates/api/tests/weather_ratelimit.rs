//! R-04 on `GET /v1/weather`: per-install / per-IP limits through the weather router and the
//! full `app()` (fixture provider). Middleware-only cases live in `ratelimit.rs`.

use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;
use weather_api::config::Config;
use weather_api::ratelimit::{INSTALL_ID_HEADER, RateLimiter};
use weather_api::weather::cache::WeatherCache;
use weather_api::weather::provider::{FixtureProvider, WeatherProvider};
use weather_api::weather::routes::{self, UPSTREAM_TIMEOUT, WeatherDeps};

const HANOI: &str = "/v1/weather?lat=21.0285&lon=105.8542&lang=vi";

fn weather_app(limiter: RateLimiter) -> Router {
    let provider = Arc::new(FixtureProvider::new().expect("bundled fixtures parse"));
    Router::new().nest(
        "/v1",
        routes::router(WeatherDeps {
            provider,
            cache: Arc::new(
                WeatherCache::new(Duration::from_secs(600))
                    .with_max_entries(100.try_into().unwrap()),
            ),
            upstream_timeout: UPSTREAM_TIMEOUT,
            limiter,
        }),
    )
}

/// Full app; `extra` supplies env vars beyond the required `GEONAMES_PATH`.
fn full_app(extra: &[(&str, &str)]) -> Router {
    let config = Config::from_lookup(|name| match name {
        "GEONAMES_PATH" => Some("tests/fixtures/cities_sample.txt".to_owned()),
        "OWM_API_KEY" => Some("test-key".to_owned()),
        _ => extra
            .iter()
            .find(|(var, _)| *var == name)
            .map(|(_, value)| (*value).to_owned()),
    })
    .expect("test config is valid");
    let provider: Arc<dyn WeatherProvider> =
        Arc::new(FixtureProvider::new().expect("bundled fixtures parse"));
    weather_api::app_with_weather_provider(&config, provider).expect("app builds")
}

fn get_with_install(uri: &str, install_id: &str) -> Request<Body> {
    Request::get(uri)
        .header(INSTALL_ID_HEADER, install_id)
        .body(Body::empty())
        .unwrap()
}

fn get_from_ip(uri: &str, ip: &str) -> Request<Body> {
    let mut req = Request::get(uri).body(Body::empty()).unwrap();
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

#[tokio::test]
async fn missing_install_id_is_limited_per_source_ip() {
    let app = weather_app(RateLimiter::new(1, Duration::from_secs(60)));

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
    let app = full_app(&[]);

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
async fn ip_ceiling_from_env_applies_across_install_ids_in_full_app() {
    let app = full_app(&[("RATE_LIMIT_IP_PER_MIN", "2")]);
    let from = |ip: &str, install_id: &str| {
        let mut req = get_from_ip(HANOI, ip);
        req.headers_mut()
            .insert(INSTALL_ID_HEADER, install_id.parse().unwrap());
        req
    };

    for install_id in ["install-1", "install-2"] {
        let (status, body) = send(&app, from("10.0.0.1", install_id)).await;
        assert_eq!(status, StatusCode::OK, "{install_id}: {body}");
    }
    let (status, body) = send(&app, from("10.0.0.1", "install-3")).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(body["error"]["code"], "rate_limited");

    let (other_ip, _) = send(&app, from("10.0.0.2", "install-3")).await;
    assert_eq!(other_ip, StatusCode::OK);
}
