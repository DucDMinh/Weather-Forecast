//! Isolated Postgres schemas for DB tests: each test gets its own `search_path`, so tests can run
//! in parallel against one `TEST_DATABASE_URL` without truncating each other's rows.

#![allow(dead_code)] // each test binary uses a different subset

use sqlx::PgPool;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};
use uuid::Uuid;

pub const MIGRATION_0001: &str = include_str!("../../migrations/0001_installs.sql");
pub const MIGRATION_0002: &str = include_str!("../../migrations/0002_billing.sql");

/// Creates an empty schema and returns a pool whose `search_path` points at it, plus the schema name.
pub async fn fresh_schema(url: &str) -> (PgPool, String) {
    let schema = format!("t_{}", Uuid::new_v4().simple());
    let admin = PgPoolOptions::new()
        .max_connections(1)
        .connect(url)
        .await
        .unwrap();
    sqlx::query(sqlx::AssertSqlSafe(format!("CREATE SCHEMA {schema}")))
        .execute(&admin)
        .await
        .unwrap();
    let options: PgConnectOptions = url.parse().unwrap();
    let pool = PgPoolOptions::new()
        .max_connections(2)
        .connect_with(options.options([("search_path", schema.as_str())]))
        .await
        .unwrap();
    (pool, schema)
}

/// Applies one migration file as raw SQL (no sqlx `migrate` feature needed).
pub async fn apply(pool: &PgPool, sql: &'static str) {
    sqlx::raw_sql(sql).execute(pool).await.unwrap();
}

/// Creates a fresh schema with migrations 0001 and 0002 applied.
pub async fn migrated_schema(url: &str) -> (PgPool, String) {
    let (pool, schema) = fresh_schema(url).await;
    apply(&pool, MIGRATION_0001).await;
    apply(&pool, MIGRATION_0002).await;
    (pool, schema)
}

pub async fn drop_schema(url: &str, schema: &str) {
    let admin = PgPoolOptions::new()
        .max_connections(1)
        .connect(url)
        .await
        .unwrap();
    sqlx::query(sqlx::AssertSqlSafe(format!("DROP SCHEMA {schema} CASCADE")))
        .execute(&admin)
        .await
        .unwrap();
}
