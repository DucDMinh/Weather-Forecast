//! Google Play billing routes.

pub mod play;
pub mod verify;

use std::time::Duration;

use axum::Router;

use crate::config::Config;
use crate::ratelimit::RateLimiter;

/// `POST /v1/billing/verify` budget per install and minute. Each call costs a Play API request
/// from one quota shared by the whole app, so it is far lower than the weather budget.
pub(crate) const VERIFY_RATE_LIMIT_PER_MIN: u32 = 10;
/// `GET /v1/me` budget per install and minute. The app calls it on startup and after purchases.
pub(crate) const ME_RATE_LIMIT_PER_MIN: u32 = 60;

/// Each billing route gets its own limiter, so spending one budget never blocks the other route.
/// The per-IP ceiling comes from `RATE_LIMIT_IP_PER_MIN`, as for weather.
pub(crate) fn rate_limiter(limit_per_min: u32, config: &Config) -> RateLimiter {
    RateLimiter::new(limit_per_min, Duration::from_secs(60))
        .with_ip_limit(config.rate_limit_ip_per_min.get())
}

pub(crate) fn router(config: &Config) -> Router {
    verify::router(rate_limiter(VERIFY_RATE_LIMIT_PER_MIN, config))
}

#[cfg(test)]
mod tests;
