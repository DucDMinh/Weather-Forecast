//! `PUT /v1/push` and `DELETE /v1/push` contract (R-08, R-11). DB cases run against an isolated
//! schema and skip without `TEST_DATABASE_URL`; the validation and no-DB cases always run.

mod common;

use axum::Extension;
use axum::Router;
use axum::body::Body;
use axum::http::{Method, Request, StatusCode};
use common::schema::{apply, drop_schema, migrated_schema};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;
use weather_api::app;
use weather_api::config::{BillingRefSecret, Config};

const SECRET: &str = "push-api-test-secret";
const MIGRATION_0003: &str = include_str!("../migrations/0003_push.sql");

fn config(database_url: Option<&str>) -> Config {
    Config::from_lookup(|name| match name {
        "GEONAMES_PATH" => Some("tests/fixtures/cities_sample.txt".to_owned()),
        "OWM_API_KEY" => Some("test-key".to_owned()),
        "DATABASE_URL" => database_url.map(str::to_owned),
        "BILLING_REF_SECRET" => Some(SECRET.to_owned()),
        _ => None,
    })
    .expect("fixture config")
}

async fn send(
    router: Router,
    method: Method,
    install_header: Option<&str>,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let mut request = Request::builder().method(method).uri("/v1/push");
    if let Some(value) = install_header {
        request = request.header("X-Install-Id", value);
    }
    let body = match body {
        Some(json_body) => {
            request = request.header("content-type", "application/json");
            Body::from(json_body.to_string())
        }
        None => Body::empty(),
    };
    let response = router.oneshot(request.body(body).unwrap()).await.unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&bytes).unwrap())
}

fn valid_body(token: &str) -> Value {
    json!({
        "fcmToken": token,
        "lat": 21.028_5,
        "lon": 105.854_2,
        "tz": "Asia/Ho_Chi_Minh",
        "lang": "vi",
        "kinds": ["rain", "summary"],
        "summaryTime": "07:30",
    })
}

/// Real router over an isolated, migrated schema (0001-0003), with the same extensions
/// `app_with_database` attaches.
async fn database_router(url: &str) -> (Router, PgPool, String) {
    let (pool, schema) = migrated_schema(url).await;
    apply(&pool, MIGRATION_0003).await;
    let router = app(&config(Some(url)))
        .unwrap()
        .layer(Extension(pool.clone()))
        .layer(Extension(BillingRefSecret::new(SECRET)));
    (router, pool, schema)
}

async fn row_count(pool: &PgPool, install: Uuid) -> i64 {
    sqlx::query_scalar("SELECT count(*) FROM push_subscriptions WHERE install_id = $1")
        .bind(install)
        .fetch_one(pool)
        .await
        .unwrap()
}

#[tokio::test]
async fn missing_or_invalid_install_header_is_400_on_put_and_delete() {
    let router = app(&config(None)).unwrap();
    for header in [None, Some("not-a-uuid")] {
        let (put_status, put_body) = send(
            router.clone(),
            Method::PUT,
            header,
            Some(valid_body("token-a")),
        )
        .await;
        assert_eq!(put_status, StatusCode::BAD_REQUEST, "PUT {header:?}");
        assert_eq!(put_body["error"]["code"], "invalid_params");

        let (delete_status, delete_body) = send(router.clone(), Method::DELETE, header, None).await;
        assert_eq!(delete_status, StatusCode::BAD_REQUEST, "DELETE {header:?}");
        assert_eq!(delete_body["error"]["code"], "invalid_params");
    }
}

#[tokio::test]
async fn invalid_registration_bodies_are_400_invalid_params() {
    let router = app(&config(None)).unwrap();
    let install = Uuid::new_v4().to_string();
    let cases = [
        json!({}),
        json!({ "fcmToken": "" }),
        with_field(valid_body("token-a"), "lat", json!(91.0)),
        with_field(valid_body("token-a"), "lon", json!(-180.5)),
        with_field(valid_body("token-a"), "tz", json!("Asia/Ho Chi Minh")),
        with_field(valid_body("token-a"), "lang", json!("xx")),
        with_field(valid_body("token-a"), "kinds", json!(["rain", "spam"])),
        with_field(valid_body("token-a"), "summaryTime", json!("25:00")),
    ];
    for body in cases {
        let (status, response) = send(
            router.clone(),
            Method::PUT,
            Some(&install),
            Some(body.clone()),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
        assert_eq!(response["error"]["code"], "invalid_params", "{body}");
        // The error text must not echo the FCM token.
        assert!(!response.to_string().contains("token-a"), "{body}");
    }
}

#[tokio::test]
async fn without_database_valid_requests_are_503_upstream_unavailable() {
    let router = app(&config(None)).unwrap();
    let install = Uuid::new_v4().to_string();
    let (put_status, put_body) = send(
        router.clone(),
        Method::PUT,
        Some(&install),
        Some(valid_body("token-a")),
    )
    .await;
    assert_eq!(put_status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(put_body["error"]["code"], "upstream_unavailable");

    let (delete_status, delete_body) = send(router, Method::DELETE, Some(&install), None).await;
    assert_eq!(delete_status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(delete_body["error"]["code"], "upstream_unavailable");
}

#[tokio::test]
async fn put_twice_upserts_one_row_and_stores_rounded_coordinates() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (router, pool, schema) = database_router(&url).await;
    let install = Uuid::new_v4();
    let install_header = install.to_string();

    let (status, body) = send(
        router.clone(),
        Method::PUT,
        Some(&install_header),
        Some(valid_body("token-a")),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "ok": true }));

    let mut updated = valid_body("token-a");
    updated["summaryTime"] = json!("08:00");
    updated["kinds"] = json!(["severe"]);
    let (status, _) = send(router, Method::PUT, Some(&install_header), Some(updated)).await;
    assert_eq!(status, StatusCode::OK);

    assert_eq!(row_count(&pool, install).await, 1);
    let (lat, lon, summary_time): (f64, f64, String) = sqlx::query_as(
        "SELECT lat, lon, summary_time FROM push_subscriptions WHERE install_id = $1",
    )
    .bind(install)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(
        (lat, lon),
        (21.03, 105.85),
        "coordinates rounded to 2 decimals"
    );
    assert_eq!(summary_time, "08:00");
    drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn unseen_install_registers_after_creating_its_install_row() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (router, pool, schema) = database_router(&url).await;
    let install = Uuid::new_v4();

    let (status, _) = send(
        router,
        Method::PUT,
        Some(&install.to_string()),
        Some(valid_body("token-a")),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let installs: i64 = sqlx::query_scalar("SELECT count(*) FROM installs WHERE install_id = $1")
        .bind(install)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(installs, 1);
    drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn delete_removes_only_this_install_and_is_idempotent() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (router, pool, schema) = database_router(&url).await;
    let install = Uuid::new_v4();
    let other = Uuid::new_v4();
    send(
        router.clone(),
        Method::PUT,
        Some(&install.to_string()),
        Some(valid_body("token-a")),
    )
    .await;
    send(
        router.clone(),
        Method::PUT,
        Some(&other.to_string()),
        Some(valid_body("token-b")),
    )
    .await;

    for _ in 0..2 {
        let (status, body) = send(
            router.clone(),
            Method::DELETE,
            Some(&install.to_string()),
            None,
        )
        .await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body, json!({ "ok": true }));
    }

    assert_eq!(
        row_count(&pool, install).await,
        0,
        "deleted install is not selected"
    );
    assert_eq!(row_count(&pool, other).await, 1, "other install untouched");
    drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn token_registered_by_another_install_moves_to_the_newest_install() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (router, pool, schema) = database_router(&url).await;
    let old_install = Uuid::new_v4();
    let new_install = Uuid::new_v4();
    send(
        router.clone(),
        Method::PUT,
        Some(&old_install.to_string()),
        Some(valid_body("shared")),
    )
    .await;
    let (status, _) = send(
        router,
        Method::PUT,
        Some(&new_install.to_string()),
        Some(valid_body("shared")),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    assert_eq!(
        row_count(&pool, old_install).await,
        0,
        "token left the old install"
    );
    assert_eq!(row_count(&pool, new_install).await, 1);
    drop_schema(&url, &schema).await;
}

fn with_field(mut body: Value, key: &str, value: Value) -> Value {
    body[key] = value;
    body
}
