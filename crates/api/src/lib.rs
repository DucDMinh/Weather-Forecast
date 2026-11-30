//! weather-api: Axum backend. `app()` builds the full router; `main.rs` only binds and serves.
//!
//! Feature modules own their routes: `weather::router()` and `geo::router()` are mounted
//! under `/v1` here once, so later tasks edit only their module files, not this one.

pub mod config;
pub mod error;
pub mod geo;
pub mod ratelimit;
pub mod weather;

use axum::Router;
use axum::routing::get;
use tower_http::trace::TraceLayer;

use crate::config::Config;

/// Builds the application router. Fallible because feature modules may load data at startup
/// (e.g. the GeoNames index from `GEONAMES_PATH`).
pub fn app(config: &Config) -> anyhow::Result<Router> {
    let v1 = Router::new()
        .merge(weather::router(config)?)
        .merge(geo::router(config)?);

    Ok(Router::new()
        .route("/healthz", get(healthz))
        .nest("/v1", v1)
        .layer(TraceLayer::new_for_http()))
}

/// R-01: liveness probe for deploy health checks.
async fn healthz() -> &'static str {
    "ok"
}
