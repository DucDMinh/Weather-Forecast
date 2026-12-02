//! Weather feature: OWM proxy, normalization, cache. Routes are mounted under `/v1` by `app()`.

pub mod cache;
pub mod model;
pub mod normalize;
pub mod owm;
pub mod provider;
pub mod routes;

use std::sync::Arc;

use axum::Router;

use crate::config::Config;
use crate::ratelimit::RateLimiter;
use crate::weather::provider::WeatherProvider;

/// Weather routes (paths relative to `/v1`, e.g. `/weather`) backed by real OWM data.
/// Fails at startup if the HTTP client cannot be built.
pub fn router(config: &Config) -> anyhow::Result<Router> {
    let provider = provider::owm_provider(config.owm_api_key.clone())?;
    Ok(router_with_provider(config, provider))
}

/// Weather routes served by `provider` (cache/limiter/timeouts still come from `config`).
pub fn router_with_provider(config: &Config, provider: Arc<dyn WeatherProvider>) -> Router {
    routes::router(routes::WeatherDeps {
        provider,
        cache_ttl: config.cache_ttl,
        cache_max_entries: config.cache_max_entries,
        upstream_timeout: routes::UPSTREAM_TIMEOUT,
        limiter: RateLimiter::default().with_ip_limit(config.rate_limit_ip_per_min.get()),
    })
}
