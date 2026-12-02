//! Postgres startup and the first versioned migration.

use axum::body::Body;
use axum::http::{Request, StatusCode};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;
use weather_api::app_with_database;
use weather_api::config::Config;

fn test_config(database_url: Option<&str>) -> Config {
    Config::from_lookup(|name| match name {
        "GEONAMES_PATH" => Some("tests/fixtures/cities_sample.txt".to_owned()),
        "OWM_API_KEY" => Some("test-key".to_owned()),
        "DATABASE_URL" => database_url.map(str::to_owned),
        "BILLING_REF_SECRET" => Some("test-billing-ref-secret".to_owned()),
        _ => None,
    })
    .expect("fixture config")
}

#[tokio::test]
async fn geo_works_without_postgres() {
    // /v1/weather is not checked here: it would call real OWM with the fake key. Its routing is
    // covered with an injected FixtureProvider in weather_api.rs / weather_ratelimit.rs.
    for database_url in [None, Some("  ")] {
        let router = app_with_database(&test_config(database_url)).await.unwrap();
        for path in ["/v1/geo/search?q=Hanoi"] {
            let request = Request::get(path).body(Body::empty()).unwrap();
            let response = router.clone().oneshot(request).await.unwrap();
            assert_eq!(response.status(), StatusCode::OK, "{path}");
        }
    }
}

#[tokio::test]
async fn invalid_postgres_url_is_redacted_in_startup_errors() {
    for url in [
        "postgres://weather:private-value@localhost:bad-port/weather",
        "https://weather:private-value@localhost/weather",
    ] {
        let config = test_config(Some(url));
        assert!(!format!("{config:?}").contains("private-value"));

        let err = app_with_database(&config).await.unwrap_err();
        assert_eq!(
            format!("{err:?}"),
            "DATABASE_URL is not a valid Postgres connection URL"
        );
    }
}

// CI runs `sqlx migrate run` before this test. Other fixture tests don't need a database.
#[tokio::test]
async fn migration_creates_installs_and_configured_server_starts() {
    let Ok(database_url) = std::env::var("TEST_DATABASE_URL") else {
        return;
    };
    let router = app_with_database(&test_config(Some(&database_url)))
        .await
        .expect("app connects to the test database");
    let request = Request::get("/healthz").body(Body::empty()).unwrap();
    assert_eq!(
        router.oneshot(request).await.unwrap().status(),
        StatusCode::OK
    );

    let pool = PgPool::connect(&database_url).await.unwrap();
    let mut tx = pool.begin().await.unwrap();
    let (_install_id, timestamp_defaults_to_now): (Uuid, bool) = sqlx::query_as(
        "INSERT INTO installs (install_id, billing_ref)
         VALUES (gen_random_uuid(), 'db-migrate-test')
         RETURNING install_id, created_at = now()",
    )
    .fetch_one(&mut *tx)
    .await
    .unwrap();
    assert!(timestamp_defaults_to_now);
    let duplicate = sqlx::query(
        "INSERT INTO installs (install_id, billing_ref)
         VALUES (gen_random_uuid(), 'db-migrate-test')
         ON CONFLICT (billing_ref) DO NOTHING",
    )
    .execute(&mut *tx)
    .await
    .unwrap();
    assert_eq!(duplicate.rows_affected(), 0);
    tx.rollback().await.unwrap();
}
