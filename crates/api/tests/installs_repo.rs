//! Install repo, billing_ref derivation, and the billing migration (0002) against a real DB.
//! DB tests run in their own schema (see `common/schema.rs`) and skip without `TEST_DATABASE_URL`.

mod common;

use common::schema::{
    MIGRATION_0001, MIGRATION_0002, apply, drop_schema, fresh_schema, migrated_schema,
};
use uuid::Uuid;
use weather_api::config::BillingRefSecret;
use weather_api::installs::{billing_ref, upsert_install};

fn test_database_url() -> Option<String> {
    std::env::var("TEST_DATABASE_URL").ok()
}

#[test]
fn billing_ref_is_stable_per_install_and_differs_across_installs_and_secrets() {
    let secret = BillingRefSecret::new("secret-one");
    let install = Uuid::new_v4();
    let other_install = Uuid::new_v4();

    let first = billing_ref(&secret, install);
    assert_eq!(first, billing_ref(&secret, install));
    assert_eq!(first.len(), 64, "hex SHA-256");
    assert!(
        first
            .chars()
            .all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c))
    );
    assert_ne!(first, billing_ref(&secret, other_install));
    assert_ne!(
        first,
        billing_ref(&BillingRefSecret::new("secret-two"), install)
    );
    // The same UUID in another textual form maps to the same reference.
    let same_uuid = Uuid::parse_str(&install.simple().to_string().to_uppercase()).unwrap();
    assert_eq!(first, billing_ref(&secret, same_uuid));
}

#[tokio::test]
async fn migrations_apply_cleanly_on_empty_schema() {
    let Some(url) = test_database_url() else {
        return;
    };
    let (pool, schema) = fresh_schema(&url).await;
    apply(&pool, MIGRATION_0001).await;
    apply(&pool, MIGRATION_0002).await;

    let tables: Vec<(String,)> = sqlx::query_as(
        "SELECT table_name::text FROM information_schema.tables
         WHERE table_schema = current_schema() ORDER BY table_name",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    let names: Vec<&str> = tables.iter().map(|(name,)| name.as_str()).collect();
    assert_eq!(names, ["billing_events", "installs", "play_subscriptions"]);
    drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn migration_0002_applies_on_database_already_at_0001_and_keeps_installs() {
    let Some(url) = test_database_url() else {
        return;
    };
    let (pool, schema) = fresh_schema(&url).await;
    apply(&pool, MIGRATION_0001).await;
    let install = Uuid::new_v4();
    upsert_install(&pool, install, "pre-0002-ref")
        .await
        .unwrap();

    apply(&pool, MIGRATION_0002).await;

    let (kept,): (String,) =
        sqlx::query_as("SELECT billing_ref FROM installs WHERE install_id = $1")
            .bind(install)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(kept, "pre-0002-ref");
    drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn upsert_install_is_idempotent() {
    let Some(url) = test_database_url() else {
        return;
    };
    let (pool, schema) = migrated_schema(&url).await;
    let secret = BillingRefSecret::new("upsert-test-secret");
    let install = Uuid::new_v4();
    let reference = billing_ref(&secret, install);

    upsert_install(&pool, install, &reference).await.unwrap();
    upsert_install(&pool, install, &reference).await.unwrap();

    let (rows, stored): (i64, String) =
        sqlx::query_as("SELECT count(*), max(billing_ref) FROM installs WHERE install_id = $1")
            .bind(install)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(rows, 1);
    assert_eq!(stored, reference);
    drop_schema(&url, &schema).await;
}
