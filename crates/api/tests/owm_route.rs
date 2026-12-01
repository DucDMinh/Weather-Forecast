//! Route-level OWM behaviour through `routes::router` (503 envelope, `air: null`, `stale`).
//! Timeouts are scaled down but keep production's ordering: outer backstop > per-call timeout.

mod common;

use std::time::Duration;

use axum::http::StatusCode;
use wiremock::{MockServer, ResponseTemplate};

use common::*;

/// Scaled-down production ordering: backstop (300 ms) above one call's timeout (200 ms).
const CALL_TIMEOUT: Duration = Duration::from_millis(200);
const BACKSTOP: Duration = Duration::from_millis(300);

#[tokio::test]
async fn quota_429_answers_503_quota_exceeded() {
    let server = MockServer::start().await;
    mount(&server, ONECALL_PATH, ResponseTemplate::new(429)).await;
    mount(&server, AIR_PATH, json_reply(AIR_OK)).await;

    let (status, body) = get_weather(
        weather_app(provider_for(&server.uri(), CALL_TIMEOUT), BACKSTOP),
        HANOI_URI,
    )
    .await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["error"]["code"], "quota_exceeded");
    assert_eq!(body["error"]["message"], "weather quota exceeded");
}

#[tokio::test]
async fn one_call_timeout_answers_503_upstream_unavailable_with_fixed_message() {
    let server = MockServer::start().await;
    mount(
        &server,
        ONECALL_PATH,
        json_reply(ONECALL_NO_MINUTELY_ALERTS).set_delay(Duration::from_secs(2)),
    )
    .await;
    mount(&server, AIR_PATH, json_reply(AIR_OK)).await;

    let (status, body) = get_weather(
        weather_app(provider_for(&server.uri(), CALL_TIMEOUT), BACKSTOP),
        HANOI_URI,
    )
    .await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["error"]["code"], "upstream_unavailable");
    assert_eq!(
        body["error"]["message"],
        "weather service is temporarily unavailable"
    );
}

/// F1 regression: a hanging Air call must not fail a healthy One Call. Air times out at the
/// per-call limit, so the request still returns 200 with `air: null`, `stale: false`, before the
/// outer backstop could fire.
#[tokio::test]
async fn slow_air_still_answers_200_with_null_air() {
    let server = MockServer::start().await;
    mount(
        &server,
        ONECALL_PATH,
        json_reply(ONECALL_NO_MINUTELY_ALERTS),
    )
    .await;
    mount(
        &server,
        AIR_PATH,
        json_reply(AIR_OK).set_delay(Duration::from_secs(2)),
    )
    .await;

    let (status, body) = get_weather(
        weather_app(provider_for(&server.uri(), CALL_TIMEOUT), BACKSTOP),
        HANOI_URI,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");
    assert!(body["air"].is_null(), "{body}");
    assert_eq!(body["stale"], false);
}

#[tokio::test]
async fn route_echoes_rounded_coordinates() {
    let server = MockServer::start().await;
    mount(
        &server,
        ONECALL_PATH,
        json_reply(ONECALL_NO_MINUTELY_ALERTS),
    )
    .await;
    mount(&server, AIR_PATH, json_reply(AIR_OK)).await;

    let (status, body) = get_weather(
        weather_app(provider_at(&server.uri()), BACKSTOP),
        "/v1/weather?lat=21.0285&lon=105.8542&lang=vi",
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        (body["lat"].as_f64(), body["lon"].as_f64()),
        (Some(21.03), Some(105.85))
    );
}
