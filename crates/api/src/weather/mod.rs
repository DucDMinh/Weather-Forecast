//! Weather feature: OWM proxy, normalization, cache. Routes are mounted under `/v1` by `app()`.

pub mod cache;
pub mod model;
pub mod normalize;
pub mod provider;
pub mod routes;

use axum::Router;

use crate::config::Config;

/// Weather routes (paths relative to `/v1`, e.g. `/weather`). Empty until layer-2-task-01.
pub fn router(_config: &Config) -> anyhow::Result<Router> {
    Ok(Router::new())
}
