//! Geo feature: countries / cities / search over GeoNames. Routes are mounted under `/v1` by `app()`.

pub mod index;

use axum::Router;

use crate::config::Config;

/// Geo routes (paths relative to `/v1`, e.g. `/geo/countries`). Fallible because the index is
/// loaded from `config.geonames_path` at startup. Empty until layer-1-task-04.
pub fn router(_config: &Config) -> anyhow::Result<Router> {
    Ok(Router::new())
}
