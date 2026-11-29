//! R-04: per-`X-Install-Id` rate limit layer, exercised through a real Axum router.

use std::net::SocketAddr;
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use axum::routing::get;
use http_body_util::BodyExt;
use serde_json::Value;
use tower::ServiceExt;
use weather_api::ratelimit::{INSTALL_ID_HEADER, RateLimiter, rate_limit};

fn limited_app(limiter: RateLimiter) -> Router {
    Router::new()
        .route("/limited", get(|| async { "ok" }))
        .layer(axum::middleware::from_fn_with_state(limiter, rate_limit))
}

fn request_with_install(install_id: &str) -> Request<Body> {
    Request::get("/limited")
        .header(INSTALL_ID_HEADER, install_id)
        .body(Body::empty())
        .unwrap()
}

fn request_from_ip(ip: &str) -> Request<Body> {
    let mut req = Request::get("/limited").body(Body::empty()).unwrap();
    let addr: SocketAddr = format!("{ip}:5000").parse().unwrap();
    req.extensions_mut().insert(ConnectInfo(addr));
    req
}

async fn send(app: &Router, req: Request<Body>) -> (StatusCode, Vec<u8>) {
    let response = app.clone().oneshot(req).await.unwrap();
    let status = response.status();
    let body = response.into_body().collect().await.unwrap().to_bytes();
    (status, body.to_vec())
}

#[tokio::test]
async fn request_61_in_a_minute_gets_429_rate_limited() {
    let app = limited_app(RateLimiter::default());

    for n in 1..=60 {
        let (status, _) = send(&app, request_with_install("install-a")).await;
        assert_eq!(status, StatusCode::OK, "request {n}");
    }

    let (status, body) = send(&app, request_with_install("install-a")).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    let body: Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(body["error"]["code"], "rate_limited");
    assert!(body["error"]["message"].is_string());
}

#[tokio::test]
async fn other_install_is_not_affected() {
    let app = limited_app(RateLimiter::new(2, Duration::from_secs(60)));

    for _ in 0..2 {
        send(&app, request_with_install("install-a")).await;
    }
    let (blocked, _) = send(&app, request_with_install("install-a")).await;
    assert_eq!(blocked, StatusCode::TOO_MANY_REQUESTS);

    let (other, _) = send(&app, request_with_install("install-b")).await;
    assert_eq!(other, StatusCode::OK);
}

#[tokio::test]
async fn custom_limit_is_applied() {
    let app = limited_app(RateLimiter::new(3, Duration::from_secs(60)));

    for _ in 0..3 {
        let (status, _) = send(&app, request_with_install("install-a")).await;
        assert_eq!(status, StatusCode::OK);
    }
    let (status, _) = send(&app, request_with_install("install-a")).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
}

#[tokio::test]
async fn missing_install_id_is_limited_per_source_ip() {
    let app = limited_app(RateLimiter::new(1, Duration::from_secs(60)));

    let (first, _) = send(&app, request_from_ip("10.0.0.1")).await;
    assert_eq!(first, StatusCode::OK);
    let (second, _) = send(&app, request_from_ip("10.0.0.1")).await;
    assert_eq!(second, StatusCode::TOO_MANY_REQUESTS);

    let (other_ip, _) = send(&app, request_from_ip("10.0.0.2")).await;
    assert_eq!(other_ip, StatusCode::OK);
}

#[tokio::test]
async fn missing_install_id_without_connect_info_is_served_not_rejected() {
    let app = limited_app(RateLimiter::default());

    let (status, body) = send(&app, Request::get("/limited").body(Body::empty()).unwrap()).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, b"ok");
}
