//! weather-api: Axum backend. `app()` builds the full router; `main.rs` only binds and serves.
//!
//! Feature modules own their routes and mount them under `/v1`.

pub mod billing;
pub mod config;
mod db;
pub mod error;
pub mod geo;
pub mod installs;
pub mod me;
pub mod notify;
pub mod ratelimit;
pub mod weather;

use axum::routing::get;
use axum::{Extension, Router};
use tower_http::trace::TraceLayer;

use crate::config::Config;

/// Builds the application router. Fallible because feature modules may load data at startup
/// (e.g. the GeoNames index from `GEONAMES_PATH`).
pub fn app(config: &Config) -> anyhow::Result<Router> {
    let v1 = Router::new()
        .merge(weather::router(config)?)
        .merge(geo::router(config)?)
        .merge(me::router())
        .merge(billing::router())
        .merge(notify::router());

    Ok(Router::new()
        .route("/healthz", get(healthz))
        .nest("/v1", v1)
        .layer(TraceLayer::new_for_http()))
}

/// Builds the server router and connects to Postgres when configured.
pub async fn app_with_database(config: &Config) -> anyhow::Result<Router> {
    let router = app(config)?;
    match (&config.database_url, &config.billing_ref_secret) {
        (Some(url), Some(secret)) => Ok(router
            .layer(Extension(db::connect(url).await?))
            .layer(Extension(secret.clone()))),
        (Some(_), None) => anyhow::bail!("BILLING_REF_SECRET is required when DATABASE_URL is set"),
        (None, _) => Ok(router),
    }
}

/// R-01: liveness probe for deploy health checks.
async fn healthz() -> &'static str {
    "ok"
}
