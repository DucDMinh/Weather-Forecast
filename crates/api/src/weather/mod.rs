//! Weather feature: OWM proxy, normalization, cache. Routes are mounted under `/v1` by `app()`.

pub mod cache;
pub mod model;
pub mod normalize;
pub mod provider;
pub mod routes;

use axum::Router;

use crate::config::Config;
use crate::ratelimit::RateLimiter;

/// Weather routes (paths relative to `/v1`, e.g. `/weather`) with the provider picked by
/// `WEATHER_PROVIDER`. Fails at startup if that provider is unavailable (e.g. `owm` before layer 5).
pub fn router(config: &Config) -> anyhow::Result<Router> {
    Ok(routes::router(routes::WeatherDeps {
        provider: provider::provider_from_env(config.weather_provider)?,
        cache_ttl: config.cache_ttl,
        upstream_timeout: routes::UPSTREAM_TIMEOUT,
        limiter: RateLimiter::default(),
    }))
}
