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
use crate::weather::cache::WeatherCache;
use crate::weather::provider::WeatherProvider;
use crate::weather::routes::SharedWeatherCache;

/// Builds the weather cache once. Hand the same `Arc` to the router and to the notify cron, so an
/// app request and a push pass for the same cell share one OWM call (R-03, R-09).
pub fn shared_cache(config: &Config) -> SharedWeatherCache {
    Arc::new(WeatherCache::from_config(config))
}

/// Weather routes (paths relative to `/v1`, e.g. `/weather`) backed by real OWM data.
/// Fails at startup if the HTTP client cannot be built.
pub fn router(config: &Config, cache: SharedWeatherCache) -> anyhow::Result<Router> {
    let provider = provider::owm_provider(config.owm_api_key.clone())?;
    Ok(router_with_provider(config, provider, cache))
}

/// Weather routes served by `provider` (limiter/timeouts still come from `config`).
pub fn router_with_provider(
    config: &Config,
    provider: Arc<dyn WeatherProvider>,
    cache: SharedWeatherCache,
) -> Router {
    routes::router(routes::WeatherDeps {
        provider,
        cache,
        upstream_timeout: routes::UPSTREAM_TIMEOUT,
        limiter: RateLimiter::default().with_ip_limit(config.rate_limit_ip_per_min.get()),
    })
}
