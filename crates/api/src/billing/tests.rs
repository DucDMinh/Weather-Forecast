#[path = "../../tests/common/schema.rs"]
mod schema;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use axum::{Extension, Router};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;
use uuid::Uuid;
use wiremock::matchers::{header, method, path};
use wiremock::{Mock, MockBuilder, MockServer, ResponseTemplate};

use std::net::{IpAddr, Ipv4Addr, SocketAddr};

use axum::extract::ConnectInfo;
use sqlx::PgPool;
use sqlx::postgres::PgPoolOptions;
use std::time::Duration;

use super::play::PlayClient;
use crate::app;
use crate::config::{BillingRefSecret, Config};

const PLAY_SCOPE_PATH: &str = "/applications/app.liveweather.android/purchases";

fn config() -> Config {
    config_with(&[])
}

/// `extra` adds or overrides env vars (e.g. `RATE_LIMIT_IP_PER_MIN`).
fn config_with(extra: &[(&str, &str)]) -> Config {
    Config::from_lookup(|key| {
        if let Some((_, value)) = extra.iter().find(|(name, _)| *name == key) {
            return Some((*value).to_owned());
        }
        match key {
            "GEONAMES_PATH" => Some("tests/fixtures/cities_sample.txt".to_owned()),
            // Config requires an OWM key; these billing tests never reach the weather route.
            "OWM_API_KEY" => Some("test-key".to_owned()),
            _ => None,
        }
    })
    .unwrap()
}

/// A pool that never connects. Verify reaches Play before any DB work, so a purchase Play
/// rejects (404) answers without touching the database, and the Play mock counts every call.
fn unreachable_pool() -> PgPool {
    PgPoolOptions::new()
        .acquire_timeout(Duration::from_millis(500))
        .connect_lazy("postgres://127.0.0.1:1/unused")
        .expect("lazy pool URL is valid")
}

/// Sets the peer address the rate limiter uses for its per-IP ceiling.
fn with_ip(mut request: Request<Body>, ip: IpAddr) -> Request<Body> {
    request
        .extensions_mut()
        .insert(ConnectInfo(SocketAddr::new(ip, 40_000)));
    request
}

fn verify_request(install: Uuid, token: &str) -> Request<Body> {
    Request::post("/v1/billing/verify")
        .header("content-type", "application/json")
        .header("x-install-id", install.to_string())
        .body(Body::from(json!({ "purchaseToken": token }).to_string()))
        .unwrap()
}

async fn send(router: &Router, request: Request<Body>) -> (StatusCode, Value) {
    let response = router.clone().oneshot(request).await.unwrap();
    let status = response.status();
    let body = response.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&body).unwrap_or(Value::Null))
}

async fn request(router: &Router, install: Uuid, token: Option<&str>) -> (StatusCode, Value) {
    let request = match token {
        Some(token) => Request::post("/v1/billing/verify")
            .header("content-type", "application/json")
            .body(Body::from(json!({ "purchaseToken": token }).to_string())),
        None => Request::get("/v1/me").body(Body::empty()),
    };
    let mut request = request.unwrap();
    request
        .headers_mut()
        .insert("x-install-id", install.to_string().parse().unwrap());
    let response = router.clone().oneshot(request).await.unwrap();
    let status = response.status();
    let body = response.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&body).unwrap())
}

fn lookup(token: &str) -> MockBuilder {
    Mock::given(method("GET"))
        .and(path(format!(
            "{PLAY_SCOPE_PATH}/subscriptionsv2/tokens/{token}"
        )))
        .and(header("authorization", "Bearer mock-play-access"))
}

fn purchase(state: &str, expiry: &str, acknowledged: bool, auto_renew: bool) -> Value {
    json!({
        "subscriptionState": format!("SUBSCRIPTION_STATE_{state}"),
        "acknowledgementState": if acknowledged {
            "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED"
        } else {
            "ACKNOWLEDGEMENT_STATE_PENDING"
        },
        "lineItems": [{
            "productId": "vip_yearly",
            "expiryTime": expiry,
            "autoRenewingPlan": { "autoRenewEnabled": auto_renew }
        }]
    })
}

async fn mock_purchase(server: &MockServer, token: &str, response: ResponseTemplate) {
    lookup(token).respond_with(response).mount(server).await;
}

#[tokio::test]
async fn rejects_empty_tokens_and_reports_missing_config() {
    let router = app(&config()).unwrap();
    let install = Uuid::new_v4();
    let (status, body) = request(&router, install, Some("")).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"]["code"], "purchase_invalid");
    let (status, body) = request(&router, install, Some("valid-shape")).await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["error"]["code"], "upstream_unavailable");
}

#[tokio::test]
async fn verifies_and_transfers_tokens_and_refreshes_vip() {
    let Ok(url) = std::env::var("TEST_DATABASE_URL") else {
        return;
    };
    let (pool, schema) = schema::migrated_schema(&url).await;
    let server = MockServer::start().await;
    let play = PlayClient::mock(format!("{}/", server.uri()).parse().unwrap(), 21_600);
    let router = app(&config())
        .unwrap()
        .layer(Extension(pool.clone()))
        .layer(Extension(play.clone()))
        .layer(Extension(BillingRefSecret::new("fixture")));

    let first = Uuid::new_v4();
    let second = Uuid::new_v4();
    let future = "2099-01-02T00:00:00.000Z";
    mock_purchase(
        &server,
        "active",
        ResponseTemplate::new(200).set_body_json(purchase("ACTIVE", future, false, true)),
    )
    .await;
    Mock::given(method("POST"))
        .and(path(format!(
            "{PLAY_SCOPE_PATH}/subscriptions/vip_yearly/tokens/active:acknowledge"
        )))
        .respond_with(ResponseTemplate::new(204))
        .expect(1)
        .mount(&server)
        .await;
    let (status, body) = request(&router, first, Some("active")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["vip"]["active"], true);
    assert_eq!(body["firstPurchase"], true);
    server.verify().await;
    server.reset().await;
    mock_purchase(
        &server,
        "active",
        ResponseTemplate::new(200).set_body_json(purchase("ACTIVE", future, true, true)),
    )
    .await;
    let (_, body) = request(&router, first, Some("active")).await;
    assert_eq!(body["firstPurchase"], false);
    // An overlapping /me refresh may already have stored a newer reading when verify commits.
    sqlx::query("UPDATE play_subscriptions SET last_verified_at = now() + interval '1 minute'")
        .execute(&pool)
        .await
        .unwrap();
    server.reset().await;
    mock_purchase(
        &server,
        "active",
        ResponseTemplate::new(200).set_body_json(purchase("CANCELED", future, true, false)),
    )
    .await;
    let (_, body) = request(&router, second, Some("active")).await;
    assert_eq!(body["firstPurchase"], false);
    assert_eq!(body["vip"]["active"], true);
    assert_eq!(body["vip"]["willRenew"], true);
    let (_, body) = request(&router, first, None).await;
    assert_eq!(body["vip"]["active"], false);
    let (subscriptions, events): (i64, i64) = sqlx::query_as(
        "SELECT (SELECT COUNT(*) FROM play_subscriptions), (SELECT COUNT(*) FROM billing_events)",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!((subscriptions, events), (1, 1));

    sqlx::query("UPDATE play_subscriptions SET last_verified_at = now() - interval '7 hours'")
        .execute(&pool)
        .await
        .unwrap();
    server.reset().await;
    mock_purchase(&server, "active", ResponseTemplate::new(503)).await;
    let (_, body) = request(&router, second, None).await;
    assert_eq!(body["vip"]["active"], true);
    // The 503 above started a 300 s backoff for this token; the next re-query must be allowed.
    play.forget_requery_backoff();
    server.reset().await;
    mock_purchase(
        &server,
        "active",
        ResponseTemplate::new(200).set_body_json(purchase("CANCELED", future, true, false)),
    )
    .await;
    let (_, body) = request(&router, second, None).await;
    assert_eq!(body["vip"]["active"], true);
    assert_eq!(body["vip"]["willRenew"], false);

    // Expired after the last check: the check must be older than the expiry to be re-queried.
    sqlx::query(
        "UPDATE play_subscriptions
         SET expires_at = now() - interval '1 minute',
             last_verified_at = now() - interval '2 minutes'",
    )
    .execute(&pool)
    .await
    .unwrap();
    server.reset().await;
    mock_purchase(
        &server,
        "active",
        ResponseTemplate::new(200).set_body_json(purchase("ACTIVE", future, true, true)),
    )
    .await;
    let (_, body) = request(&router, second, None).await;
    assert_eq!(body["vip"]["active"], true);
    assert_eq!(body["vip"]["willRenew"], true);

    mock_purchase(
        &server,
        "pending",
        ResponseTemplate::new(200)
            .set_body_json(json!({ "subscriptionState": "SUBSCRIPTION_STATE_PENDING" })),
    )
    .await;
    mock_purchase(
        &server,
        "expired",
        ResponseTemplate::new(200).set_body_json(purchase(
            "EXPIRED",
            "2000-01-01T00:00:00Z",
            false,
            false,
        )),
    )
    .await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(500))
        .expect(0)
        .mount(&server)
        .await;
    for token in ["pending", "expired"] {
        let (status, body) = request(&router, first, Some(token)).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["vip"]["active"], false);
        assert_eq!(body["firstPurchase"], false);
    }

    let mut replacement = purchase("ACTIVE", future, true, true);
    replacement["linkedPurchaseToken"] = json!("active");
    mock_purchase(
        &server,
        "replacement",
        ResponseTemplate::new(200).set_body_json(replacement),
    )
    .await;
    let (_, body) = request(&router, first, Some("replacement")).await;
    assert_eq!(body["vip"]["active"], true);
    let (_, body) = request(&router, second, None).await;
    assert_eq!(body["vip"]["active"], false);

    let mut new_purchase = purchase("ACTIVE", future, true, true);
    new_purchase["linkedPurchaseToken"] = json!("unknown-old");
    mock_purchase(
        &server,
        "new-first",
        ResponseTemplate::new(200).set_body_json(new_purchase),
    )
    .await;
    mock_purchase(
        &server,
        "unknown-old",
        ResponseTemplate::new(200).set_body_json(purchase("CANCELED", future, true, false)),
    )
    .await;
    let (_, body) = request(&router, second, Some("new-first")).await;
    assert_eq!(body["vip"]["active"], true);
    let late_install = Uuid::new_v4();
    let (_, body) = request(&router, late_install, Some("unknown-old")).await;
    assert_eq!(body["vip"]["active"], false);
    assert_eq!(body["firstPurchase"], false);

    mock_purchase(&server, "invalid", ResponseTemplate::new(404)).await;
    let (status, body) = request(&router, first, Some("invalid")).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"]["code"], "purchase_invalid");
    assert!(!body.to_string().contains("\"invalid\""));
    server.verify().await;
    pool.close().await;
    let (status, body) = request(&router, first, None).await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["error"]["code"], "upstream_unavailable");
    schema::drop_schema(&url, &schema).await;
}

fn me_request(install: Uuid) -> Request<Body> {
    Request::get("/v1/me")
        .header("x-install-id", install.to_string())
        .body(Body::empty())
        .unwrap()
}

#[tokio::test]
async fn verify_is_rate_limited_per_install_before_play_is_called() {
    let server = MockServer::start().await;
    // 404 = Play rejects the token; answered before any DB work. Exactly 10 calls from the
    // first install, then 1 from a second install: the 11th request of the first must not reach Play.
    lookup("junk")
        .respond_with(ResponseTemplate::new(404))
        .expect(11)
        .mount(&server)
        .await;
    let router = app(&config())
        .unwrap()
        .layer(Extension(unreachable_pool()))
        .layer(Extension(BillingRefSecret::new("fixture")))
        .layer(Extension(PlayClient::mock(
            format!("{}/", server.uri()).parse().unwrap(),
            21_600,
        )));

    let install = Uuid::new_v4();
    for n in 1..=10 {
        let (status, body) = send(&router, verify_request(install, "junk")).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "request {n}: {body}");
    }
    let (status, body) = send(&router, verify_request(install, "junk")).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(body["error"]["code"], "rate_limited");

    let (status, _) = send(&router, verify_request(Uuid::new_v4(), "junk")).await;
    assert_eq!(
        status,
        StatusCode::BAD_REQUEST,
        "another install has its own budget"
    );
    server.verify().await;
}

#[tokio::test]
async fn verify_ip_ceiling_caps_rotating_install_ids() {
    let server = MockServer::start().await;
    lookup("junk")
        .respond_with(ResponseTemplate::new(404))
        .expect(2)
        .mount(&server)
        .await;
    let router = app(&config_with(&[("RATE_LIMIT_IP_PER_MIN", "2")]))
        .unwrap()
        .layer(Extension(unreachable_pool()))
        .layer(Extension(BillingRefSecret::new("fixture")))
        .layer(Extension(PlayClient::mock(
            format!("{}/", server.uri()).parse().unwrap(),
            21_600,
        )));

    let peer = IpAddr::V4(Ipv4Addr::new(10, 0, 0, 1));
    for _ in 0..2 {
        let request = with_ip(verify_request(Uuid::new_v4(), "junk"), peer);
        let (status, _) = send(&router, request).await;
        assert_eq!(status, StatusCode::BAD_REQUEST);
    }
    let request = with_ip(verify_request(Uuid::new_v4(), "junk"), peer);
    let (status, body) = send(&router, request).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(body["error"]["code"], "rate_limited");
    server.verify().await;
}

#[tokio::test]
async fn me_is_rate_limited_per_install_and_billing_budgets_do_not_touch_weather() {
    let router = app(&config()).unwrap();
    let install = Uuid::new_v4();
    // Without a DB /me answers 503 straight away; the limiter still counts every request.
    for n in 1..=60 {
        let (status, body) = send(&router, me_request(install)).await;
        assert_eq!(
            status,
            StatusCode::SERVICE_UNAVAILABLE,
            "request {n}: {body}"
        );
    }
    let (status, body) = send(&router, me_request(install)).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(body["error"]["code"], "rate_limited");

    // Verify has its own budget, and weather has its own again. A request with no `lat`
    // is rejected by validation before any OWM call, so it proves the budget only.
    for _ in 0..10 {
        let (status, _) = send(&router, verify_request(install, "junk")).await;
        assert_ne!(status, StatusCode::TOO_MANY_REQUESTS);
    }
    let weather = Request::get("/v1/weather")
        .header("x-install-id", install.to_string())
        .body(Body::empty())
        .unwrap();
    let (status, body) = send(&router, weather).await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
}

/// Skips DB-backed tests when `TEST_DATABASE_URL` is unset. Cargo hides a passing test's stdout,
/// so the skip line is only visible with `--nocapture`.
fn database_url_or_skip() -> Option<String> {
    let url = std::env::var("TEST_DATABASE_URL").ok();
    if url.is_none() {
        println!("SKIPPED: TEST_DATABASE_URL not set");
    }
    url
}

/// Router over a migrated schema with `play` attached, the same wiring `app_with_database` uses.
async fn requery_router(url: &str, play: PlayClient) -> (Router, PgPool, String) {
    let (pool, schema) = schema::migrated_schema(url).await;
    let router = app(&config())
        .unwrap()
        .layer(Extension(pool.clone()))
        .layer(Extension(BillingRefSecret::new("fixture")))
        .layer(Extension(play));
    (router, pool, schema)
}

/// Inserts a new install with one subscription row. The offsets are SQL intervals from `now()`.
async fn insert_row(pool: &PgPool, token: &str, expires_in: &str, verified_in: &str) -> Uuid {
    let install = Uuid::new_v4();
    let reference = crate::installs::billing_ref(&BillingRefSecret::new("fixture"), install);
    crate::installs::upsert_install(pool, install, &reference)
        .await
        .unwrap();
    sqlx::query(
        "INSERT INTO play_subscriptions
            (token, product_id, install_id, expires_at, will_renew, acknowledged, last_verified_at)
         VALUES ($1, 'vip_yearly', $2, now() + $3::text::interval, true, true, now() + $4::text::interval)",
    )
    .bind(token)
    .bind(install)
    .bind(expires_in)
    .bind(verified_in)
    .execute(pool)
    .await
    .unwrap();
    install
}

fn active_purchase_response(delay: Duration) -> ResponseTemplate {
    ResponseTemplate::new(200)
        .set_delay(delay)
        .set_body_json(purchase("ACTIVE", "2099-01-02T00:00:00.000Z", true, true))
}

#[tokio::test]
async fn expired_row_is_asked_once_and_then_served_from_db() {
    let Some(url) = database_url_or_skip() else {
        return;
    };
    let server = MockServer::start().await;
    lookup("gone")
        .respond_with(ResponseTemplate::new(404))
        .expect(1)
        .mount(&server)
        .await;
    let play = PlayClient::mock(format!("{}/", server.uri()).parse().unwrap(), 21_600);
    let (router, pool, schema) = requery_router(&url, play).await;
    let install = insert_row(&pool, "gone", "-1 hour", "-2 hours").await;
    let (expires_before, verified_before): (i64, time::OffsetDateTime) = sqlx::query_as(
        "SELECT EXTRACT(EPOCH FROM expires_at)::bigint, last_verified_at
         FROM play_subscriptions WHERE install_id = $1",
    )
    .bind(install)
    .fetch_one(&pool)
    .await
    .unwrap();

    for n in 1..=3 {
        let (status, body) = request(&router, install, None).await;
        assert_eq!(status, StatusCode::OK, "request {n}");
        assert_eq!(body["vip"]["active"], false, "request {n}");
        assert_eq!(body["vip"]["productId"], "vip_yearly", "request {n}");
    }
    // Play was asked once; the 404 was recorded as a check, so later requests stay in the DB.
    server.verify().await;
    // Confirm-expired only moves the check time: the expiry and the active flag stay as they were.
    let (expires_after, verified_after): (i64, time::OffsetDateTime) = sqlx::query_as(
        "SELECT EXTRACT(EPOCH FROM expires_at)::bigint, last_verified_at
         FROM play_subscriptions WHERE install_id = $1",
    )
    .bind(install)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(expires_after, expires_before, "expiresAt must not change");
    assert!(
        verified_after > verified_before,
        "last_verified_at must advance"
    );
    schema::drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn play_outage_serves_db_and_backs_off_the_token() {
    let Some(url) = database_url_or_skip() else {
        return;
    };
    let server = MockServer::start().await;
    lookup("flaky")
        .respond_with(ResponseTemplate::new(503))
        .expect(1)
        .mount(&server)
        .await;
    let play = PlayClient::mock(format!("{}/", server.uri()).parse().unwrap(), 21_600);
    let (router, pool, schema) = requery_router(&url, play).await;
    let install = insert_row(&pool, "flaky", "30 days", "-7 hours").await;

    for n in 1..=2 {
        let (status, body) = request(&router, install, None).await;
        assert_eq!(status, StatusCode::OK, "request {n}");
        assert_eq!(body["vip"]["active"], true, "request {n}");
    }
    // The second request is inside the backoff window, so Play is not called again.
    server.verify().await;
    schema::drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn slow_play_is_cut_off_by_the_me_deadline() {
    let Some(url) = database_url_or_skip() else {
        return;
    };
    let server = MockServer::start().await;
    lookup("slow")
        .respond_with(active_purchase_response(Duration::from_secs(10)))
        .expect(1)
        .mount(&server)
        .await;
    let play = PlayClient::mock(format!("{}/", server.uri()).parse().unwrap(), 21_600);
    let (router, pool, schema) = requery_router(&url, play).await;
    let install = insert_row(&pool, "slow", "30 days", "-7 hours").await;

    let started = std::time::Instant::now();
    let (status, body) = request(&router, install, None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["vip"]["active"], true);
    assert!(
        started.elapsed() < Duration::from_secs(5),
        "/v1/me waited {:?} for Play",
        started.elapsed()
    );
    server.verify().await;
    schema::drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn concurrent_me_requests_for_one_token_share_one_play_call() {
    let Some(url) = database_url_or_skip() else {
        return;
    };
    let server = MockServer::start().await;
    lookup("busy")
        // Long enough that all three requests overlap the in-flight call; still under the 3 s deadline.
        .respond_with(active_purchase_response(Duration::from_secs(2)))
        .expect(1)
        .mount(&server)
        .await;
    let play = PlayClient::mock(format!("{}/", server.uri()).parse().unwrap(), 21_600);
    let (router, pool, schema) = requery_router(&url, play).await;
    let install = insert_row(&pool, "busy", "30 days", "-7 hours").await;

    let (first, second, third) = tokio::join!(
        request(&router, install, None),
        request(&router, install, None),
        request(&router, install, None),
    );
    for (status, body) in [first, second, third] {
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["vip"]["active"], true);
    }
    server.verify().await;
    schema::drop_schema(&url, &schema).await;
}

/// Test router over a migrated schema with a Play mock, plus the Play server for mounting tokens.
async fn first_purchase_router(url: &str) -> (Router, PgPool, String, MockServer) {
    let (pool, schema) = schema::migrated_schema(url).await;
    let server = MockServer::start().await;
    let play = PlayClient::mock(format!("{}/", server.uri()).parse().unwrap(), 21_600);
    let router = app(&config())
        .unwrap()
        .layer(Extension(pool.clone()))
        .layer(Extension(play))
        .layer(Extension(BillingRefSecret::new("fixture")));
    (router, pool, schema, server)
}

/// `firstPurchase` is per install: resubscribe, a fresh unlinked token, and an OQ#8 restore of an
/// old token on another install all answer false; a new install's first token answers true.
#[tokio::test]
async fn first_purchase_is_reported_once_per_install() {
    let Some(url) = database_url_or_skip() else {
        return;
    };
    let (router, _pool, schema, server) = first_purchase_router(&url).await;
    let future = "2099-01-02T00:00:00.000Z";
    let mut resubscribe = purchase("ACTIVE", future, true, true);
    resubscribe["linkedPurchaseToken"] = json!("first-token");
    for (token, body) in [
        ("first-token", purchase("ACTIVE", future, true, true)),
        ("resubscribe-token", resubscribe),
        ("unlinked-token", purchase("ACTIVE", future, true, true)),
        ("other-token", purchase("ACTIVE", future, true, true)),
        ("fresh-token", purchase("ACTIVE", future, true, true)),
    ] {
        mock_purchase(
            &server,
            token,
            ResponseTemplate::new(200).set_body_json(body),
        )
        .await;
    }
    mock_purchase(
        &server,
        "pending-token",
        ResponseTemplate::new(200)
            .set_body_json(json!({ "subscriptionState": "SUBSCRIPTION_STATE_PENDING" })),
    )
    .await;

    let install_a = Uuid::new_v4();
    let install_b = Uuid::new_v4();
    let install_c = Uuid::new_v4();
    let cases = [
        (install_a, "first-token", true),
        (install_a, "first-token", false),
        (install_a, "resubscribe-token", false),
        (install_a, "unlinked-token", false),
        (install_b, "other-token", true),
        (install_b, "first-token", false),
        (install_c, "pending-token", false),
        (install_c, "fresh-token", true),
    ];
    for (install, token, expected) in cases {
        let (status, body) = request(&router, install, Some(token)).await;
        assert_eq!(status, StatusCode::OK, "{token}: {body}");
        assert_eq!(body["firstPurchase"], expected, "{token} on {install}");
    }
    // The resubscribe chain keeps VIP on install A.
    let (_, body) = request(&router, install_a, None).await;
    assert_eq!(body["vip"]["active"], true);
    schema::drop_schema(&url, &schema).await;
}

/// The verify for token-b must wait for the install lock. The test holds that lock like a concurrent
/// verify of token-a that has not committed yet, so token-b has to see token-a's event after commit.
#[tokio::test]
async fn second_token_waits_for_install_lock_then_sees_first_report() {
    let Some(url) = database_url_or_skip() else {
        return;
    };
    let (router, pool, schema, server) = first_purchase_router(&url).await;
    mock_purchase(
        &server,
        "token-b",
        ResponseTemplate::new(200).set_body_json(purchase(
            "ACTIVE",
            "2099-01-02T00:00:00.000Z",
            true,
            true,
        )),
    )
    .await;
    let install = Uuid::new_v4();
    let reference = crate::installs::billing_ref(&BillingRefSecret::new("fixture"), install);
    crate::installs::upsert_install(&pool, install, &reference)
        .await
        .unwrap();

    let mut concurrent = pool.begin().await.unwrap();
    sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))")
        .bind(super::verify::install_lock_key(install))
        .execute(&mut *concurrent)
        .await
        .unwrap();
    sqlx::query(
        "INSERT INTO billing_events (event_key, kind, purchase_token, install_id)
         VALUES ('verify:token-a', 'verify', 'token-a', $1)",
    )
    .bind(install)
    .execute(&mut *concurrent)
    .await
    .unwrap();

    let racing_router = router.clone();
    let racing =
        tokio::spawn(async move { request(&racing_router, install, Some("token-b")).await });
    tokio::time::sleep(Duration::from_millis(300)).await;
    assert!(
        !racing.is_finished(),
        "verify for token-b must wait for the install lock"
    );
    concurrent.commit().await.unwrap();
    let (status, body) = racing.await.unwrap();
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["firstPurchase"], false);
    schema::drop_schema(&url, &schema).await;
}

/// Two unlinked tokens of one install verified together: at most one may report "first".
#[tokio::test]
async fn simultaneous_tokens_of_one_install_report_first_purchase_at_most_once() {
    let Some(url) = database_url_or_skip() else {
        return;
    };
    let (router, _pool, schema, server) = first_purchase_router(&url).await;
    // A short Play delay makes both requests wait on Play at the same time, so their DB phases
    // are likely to overlap. Overlap is not guaranteed; the exact-one assert holds either way, and
    // the lock-wait test above is what proves the serialization.
    for token in ["token-c", "token-d"] {
        mock_purchase(
            &server,
            token,
            ResponseTemplate::new(200)
                .set_delay(Duration::from_millis(200))
                .set_body_json(purchase("ACTIVE", "2099-01-02T00:00:00.000Z", true, true)),
        )
        .await;
    }
    let install = Uuid::new_v4();
    let (first, second) = tokio::join!(
        request(&router, install, Some("token-c")),
        request(&router, install, Some("token-d")),
    );
    assert_eq!(first.0, StatusCode::OK, "{}", first.1);
    assert_eq!(second.0, StatusCode::OK, "{}", second.1);
    let reported = [&first.1, &second.1]
        .into_iter()
        .filter(|body| body["firstPurchase"] == true)
        .count();
    assert_eq!(reported, 1, "exactly one token must report firstPurchase");
    assert_eq!(first.1["vip"]["active"], true);
    assert_eq!(second.1["vip"]["active"], true);
    schema::drop_schema(&url, &schema).await;
}
