//! `GET /v1/me` contract (decision #52). DB cases run against an isolated schema and attach the
//! pool the same way `app_with_database` does; the no-DB cases go through the real `app()` router.

mod common;

use axum::Extension;
use axum::Router;
use axum::body::Body;
use axum::http::{Request, StatusCode};
use common::schema::{drop_schema, migrated_schema};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;
use weather_api::app;
use weather_api::config::{BillingRefSecret, Config};
use weather_api::installs::{billing_ref, upsert_install};

const SECRET: &str = "me-api-test-secret";

fn config(database_url: Option<&str>) -> Config {
    Config::from_lookup(|name| match name {
        "GEONAMES_PATH" => Some("tests/fixtures/cities_sample.txt".to_owned()),
        "WEATHER_PROVIDER" => Some("fixture".to_owned()),
        "DATABASE_URL" => database_url.map(str::to_owned),
        "BILLING_REF_SECRET" => Some(SECRET.to_owned()),
        _ => None,
    })
    .expect("fixture config")
}

async fn get_me(router: Router, install_header: Option<&str>) -> (StatusCode, Value) {
    let mut request = Request::get("/v1/me");
    if let Some(value) = install_header {
        request = request.header("X-Install-Id", value);
    }
    let response = router
        .oneshot(request.body(Body::empty()).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&bytes).unwrap())
}

#[tokio::test]
async fn missing_or_invalid_install_header_is_400_invalid_params() {
    let router = app(&config(None)).unwrap();
    for header in [None, Some("not-a-uuid"), Some("")] {
        let (status, body) = get_me(router.clone(), header).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{header:?}");
        assert_eq!(body["error"]["code"], "invalid_params", "{header:?}");
    }
}

#[tokio::test]
async fn without_database_valid_request_is_503_upstream_unavailable() {
    let router = app(&config(None)).unwrap();
    let install = Uuid::new_v4().to_string();
    let (status, body) = get_me(router, Some(&install)).await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["error"]["code"], "upstream_unavailable");
}

/// Real router over an isolated, migrated schema; mirrors what `app_with_database` attaches.
async fn database_router(url: &str) -> (Router, PgPool, String) {
    let (pool, schema) = migrated_schema(url).await;
    let router = app(&config(Some(url)))
        .unwrap()
        .layer(Extension(pool.clone()))
        .layer(Extension(BillingRefSecret::new(SECRET)));
    (router, pool, schema)
}

async fn insert_subscription(
    pool: &PgPool,
    install: Uuid,
    product_id: &str,
    expires_in_secs: i64,
    will_renew: Option<bool>,
    superseded_by: Option<&str>,
) {
    sqlx::query(
        "INSERT INTO play_subscriptions
            (token, product_id, install_id, expires_at, will_renew, superseded_by)
         VALUES ($1, $2, $3, now() + make_interval(secs => $4::float8), $5, $6)",
    )
    .bind(format!("tok-{}", Uuid::new_v4()))
    .bind(product_id)
    .bind(install)
    .bind(expires_in_secs)
    .bind(will_renew)
    .bind(superseded_by)
    .execute(pool)
    .await
    .unwrap();
}

async fn install_with_ref(pool: &PgPool) -> Uuid {
    let install = Uuid::new_v4();
    upsert_install(
        pool,
        install,
        &billing_ref(&BillingRefSecret::new(SECRET), install),
    )
    .await
    .unwrap();
    install
}

#[tokio::test]
async fn new_install_is_inactive_with_billing_ref_and_no_subscription_fields() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (router, _pool, schema) = database_router(&url).await;
    let install = Uuid::new_v4();
    let expected_ref = billing_ref(&BillingRefSecret::new(SECRET), install);

    let (status, body) = get_me(router.clone(), Some(&install.to_string())).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body,
        json!({ "vip": { "active": false }, "billingRef": expected_ref })
    );

    // Second call: same install, same reference.
    let (_, again) = get_me(router, Some(&install.to_string())).await;
    assert_eq!(again["billingRef"], expected_ref);
    drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn active_subscription_reports_fields_with_unix_second_expiry() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (router, pool, schema) = database_router(&url).await;
    let install = install_with_ref(&pool).await;
    insert_subscription(&pool, install, "vip_monthly", 30 * 86_400, Some(true), None).await;
    let (expected_epoch,): (i64,) = sqlx::query_as(
        "SELECT EXTRACT(EPOCH FROM expires_at)::bigint FROM play_subscriptions WHERE install_id = $1",
    )
    .bind(install)
    .fetch_one(&pool)
    .await
    .unwrap();

    let (status, body) = get_me(router, Some(&install.to_string())).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["vip"]["active"], true);
    assert_eq!(body["vip"]["productId"], "vip_monthly");
    assert_eq!(body["vip"]["willRenew"], true);
    assert_eq!(body["vip"]["expiresAt"], expected_epoch);
    drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn expired_subscription_is_inactive_and_unknown_renewal_is_omitted() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (router, pool, schema) = database_router(&url).await;
    let install = install_with_ref(&pool).await;
    insert_subscription(&pool, install, "vip_monthly", -86_400, None, None).await;

    let (_, body) = get_me(router, Some(&install.to_string())).await;
    assert_eq!(body["vip"]["active"], false);
    assert_eq!(body["vip"]["productId"], "vip_monthly");
    assert!(body["vip"].get("willRenew").is_none(), "{body}");
    drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn superseded_subscription_is_ignored() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (router, pool, schema) = database_router(&url).await;
    let install = install_with_ref(&pool).await;
    insert_subscription(
        &pool,
        install,
        "vip_monthly",
        30 * 86_400,
        Some(true),
        Some("tok-other"),
    )
    .await;

    let (_, body) = get_me(router, Some(&install.to_string())).await;
    assert_eq!(body["vip"], json!({ "active": false }));
    drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn newest_expiry_wins_among_live_subscriptions() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (router, pool, schema) = database_router(&url).await;
    let install = install_with_ref(&pool).await;
    insert_subscription(&pool, install, "vip_monthly", 86_400, Some(false), None).await;
    insert_subscription(&pool, install, "vip_yearly", 60 * 86_400, Some(true), None).await;

    let (_, body) = get_me(router, Some(&install.to_string())).await;
    assert_eq!(body["vip"]["productId"], "vip_yearly");
    assert_eq!(body["vip"]["active"], true);
    drop_schema(&url, &schema).await;
}
