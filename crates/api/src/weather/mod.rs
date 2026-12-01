//! Weather feature: OWM proxy, normalization, cache. Routes are mounted under `/v1` by `app()`.

pub mod cache;
pub mod model;
pub mod normalize;
pub mod owm;
pub mod provider;
pub mod routes;

use axum::Router;

use crate::config::Config;
use crate::ratelimit::RateLimiter;

/// Weather routes (paths relative to `/v1`, e.g. `/weather`) with the provider picked by
/// `WEATHER_PROVIDER`. Fails at startup if the provider cannot be built (e.g. `owm` without a key).
pub fn router(config: &Config) -> anyhow::Result<Router> {
    Ok(routes::router(routes::WeatherDeps {
        provider: provider::provider_from_env(config.weather_provider, config.owm_api_key.clone())?,
        cache_ttl: config.cache_ttl,
        cache_max_entries: config.cache_max_entries,
        upstream_timeout: routes::UPSTREAM_TIMEOUT,
        limiter: RateLimiter::default().with_ip_limit(config.rate_limit_ip_per_min.get()),
    }))
}
