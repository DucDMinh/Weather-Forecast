//! `OwmProvider` against a wiremock upstream (no real OWM key needed): parallel calls, Air
//! degradation, quota/timeout/auth mapping, rounding + lang mapping, missing `minutely`/`alerts`,
//! `rain: {}`. Route-level behaviour lives in `owm_route.rs`, key secrecy in `owm_secrecy.rs`.

mod common;

use std::time::{Duration, Instant};

use serde_json::Value;
use weather_api::weather::provider::{ProviderError, WeatherProvider};
use wiremock::matchers::{method, path, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

use common::*;

#[tokio::test]
async fn one_call_and_air_are_requested_in_parallel() {
    let server = MockServer::start().await;
    let delay = Duration::from_millis(400);
    mount(
        &server,
        ONECALL_PATH,
        json_reply(ONECALL_NO_MINUTELY_ALERTS).set_delay(delay),
    )
    .await;
    mount(&server, AIR_PATH, json_reply(AIR_OK).set_delay(delay)).await;

    let started = Instant::now();
    let payload = provider_at(&server.uri())
        .fetch(21.03, 105.85, "vi")
        .await
        .expect("fetch ok");
    let elapsed = started.elapsed();

    // Sequential calls would need ~800 ms; concurrent ones finish in about one delay.
    assert!(elapsed < Duration::from_millis(700), "took {elapsed:?}");
    assert!(payload.air.is_some());
}

#[tokio::test]
async fn air_failure_keeps_one_call_and_sets_air_to_null() {
    let server = MockServer::start().await;
    mount(&server, ONECALL_PATH, json_reply(ONECALL_WITH_MINUTELY)).await;
    mount(&server, AIR_PATH, ResponseTemplate::new(500)).await;

    let payload = provider_at(&server.uri())
        .fetch(21.03, 105.85, "en")
        .await
        .expect("one call ok");
    assert!(payload.air.is_none());
    assert!(payload.minutely.is_some());
}

#[tokio::test]
async fn air_timeout_does_not_fail_the_request() {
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

    let payload = provider_for(&server.uri(), Duration::from_millis(200))
        .fetch(21.03, 105.85, "en")
        .await
        .expect("one call ok");
    assert!(payload.air.is_none());
}

#[tokio::test]
async fn coordinates_are_rounded_and_zh_maps_to_zh_cn() {
    let server = MockServer::start().await;
    // Only matches the rounded coordinates and the OWM language code; anything else is a 404.
    Mock::given(method("GET"))
        .and(path(ONECALL_PATH))
        .and(query_param("lat", "21.03"))
        .and(query_param("lon", "105.85"))
        .and(query_param("lang", "zh_cn"))
        .and(query_param("units", "metric"))
        .and(query_param("appid", KEY))
        .respond_with(json_reply(ONECALL_NO_MINUTELY_ALERTS))
        .mount(&server)
        .await;
    mount(&server, AIR_PATH, json_reply(AIR_OK)).await;

    provider_at(&server.uri())
        .fetch(21.0285, 105.8542, "zh")
        .await
        .expect("matched rounded request");
}

#[tokio::test]
async fn missing_minutely_and_alerts_are_absent_not_errors() {
    let server = MockServer::start().await;
    mount(
        &server,
        ONECALL_PATH,
        json_reply(ONECALL_NO_MINUTELY_ALERTS),
    )
    .await;
    mount(&server, AIR_PATH, json_reply(AIR_OK)).await;

    let payload = provider_at(&server.uri())
        .fetch(21.03, 105.85, "en")
        .await
        .expect("fetch ok");
    assert!(payload.minutely.is_none());
    assert!(payload.alerts.is_none());
    let json: Value = serde_json::to_value(&payload).unwrap();
    assert!(json.get("minutely").is_none() && json.get("alerts").is_none());
}

#[tokio::test]
async fn empty_rain_object_is_dropped_from_current_and_hourly() {
    let server = MockServer::start().await;
    mount(&server, ONECALL_PATH, json_reply(ONECALL_EMPTY_RAIN)).await;
    mount(&server, AIR_PATH, json_reply(AIR_OK)).await;

    let payload = provider_at(&server.uri())
        .fetch(21.03, 105.85, "en")
        .await
        .expect("fetch ok");
    let json: Value = serde_json::to_value(&payload).unwrap();
    assert!(json["current"].get("rain").is_none(), "{json}");
    assert!(json["hourly"][0].get("rain").is_none(), "{json}");
}

#[tokio::test]
async fn quota_429_maps_to_quota() {
    let server = MockServer::start().await;
    mount(&server, ONECALL_PATH, ResponseTemplate::new(429)).await;
    mount(&server, AIR_PATH, json_reply(AIR_OK)).await;

    let err = provider_at(&server.uri())
        .fetch(21.03, 105.85, "en")
        .await
        .unwrap_err();
    assert_eq!(err, ProviderError::Quota);
}

#[tokio::test]
async fn upstream_500_and_401_map_to_upstream() {
    for status in [500u16, 401] {
        let server = MockServer::start().await;
        mount(&server, ONECALL_PATH, ResponseTemplate::new(status)).await;
        mount(&server, AIR_PATH, json_reply(AIR_OK)).await;

        let err = provider_at(&server.uri())
            .fetch(21.03, 105.85, "en")
            .await
            .unwrap_err();
        assert!(
            matches!(err, ProviderError::Upstream(_)),
            "{status}: {err:?}"
        );
    }
}

#[tokio::test]
async fn one_call_slower_than_call_timeout_is_timeout() {
    let server = MockServer::start().await;
    mount(
        &server,
        ONECALL_PATH,
        json_reply(ONECALL_NO_MINUTELY_ALERTS).set_delay(Duration::from_secs(2)),
    )
    .await;
    mount(&server, AIR_PATH, json_reply(AIR_OK)).await;

    let err = provider_for(&server.uri(), Duration::from_millis(150))
        .fetch(21.03, 105.85, "en")
        .await
        .unwrap_err();
    assert_eq!(err, ProviderError::Timeout);
}
