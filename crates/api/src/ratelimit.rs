//! Fixed-window rate limit keyed by `X-Install-Id` (R-04), answering 429 `rate_limited` (R-10).
//!
//! Only the layer lives here; routes opt in (layer-2-task-01 attaches it to `/v1/weather`):
//!
//! ```ignore
//! router.layer(axum::middleware::from_fn_with_state(RateLimiter::default(), rate_limit))
//! ```
//!
//! Requests without a usable `X-Install-Id` are limited per source IP (decision #6), never
//! rejected with 400. The IP comes from `ConnectInfo<SocketAddr>`, which only exists when the
//! server is started with `into_make_service_with_connect_info::<SocketAddr>()`; without it all
//! header-less requests share one bucket.

use std::collections::HashMap;
use std::net::{IpAddr, SocketAddr};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use axum::extract::{ConnectInfo, Request, State};
use axum::http::HeaderMap;
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

use crate::error::{AppError, ErrorCode};

pub const INSTALL_ID_HEADER: &str = "x-install-id";
const DEFAULT_LIMIT: u32 = 60;
const DEFAULT_WINDOW: Duration = Duration::from_secs(60);
/// Install ids are UUIDs (36 chars). Longer values are treated as absent so a client cannot
/// make the server store arbitrarily large keys.
const MAX_INSTALL_ID_LEN: usize = 64;

/// Who a request is counted against. Separate variants so an install id that looks like an IP
/// never shares a bucket with that IP.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
enum ClientKey {
    Install(String),
    Ip(IpAddr),
    /// No install id and no `ConnectInfo` available.
    Unknown,
}

#[derive(Debug)]
struct WindowCount {
    started_at: Instant,
    count: u32,
}

#[derive(Debug)]
struct Buckets {
    by_client: HashMap<ClientKey, WindowCount>,
    last_sweep: Instant,
}

/// Shared limiter state: at most `limit` requests per client per `window`.
/// Cheap to clone; clones share the same counters.
#[derive(Debug, Clone)]
pub struct RateLimiter {
    limit: u32,
    window: Duration,
    buckets: Arc<Mutex<Buckets>>,
}

impl Default for RateLimiter {
    /// R-04 default: 60 requests per minute.
    fn default() -> Self {
        Self::new(DEFAULT_LIMIT, DEFAULT_WINDOW)
    }
}

impl RateLimiter {
    pub fn new(limit: u32, window: Duration) -> Self {
        Self {
            limit,
            window,
            buckets: Arc::new(Mutex::new(Buckets {
                by_client: HashMap::new(),
                last_sweep: Instant::now(),
            })),
        }
    }

    /// Records one request for `key` at `now`; returns `false` when it exceeds the limit.
    /// Time is a parameter so window/eviction behaviour is testable without a real clock.
    fn try_acquire(&self, key: ClientKey, now: Instant) -> bool {
        // A poisoned lock only means another request panicked mid-update; the counters are
        // still plain integers, so keep serving rather than failing every later request.
        let mut buckets = self.buckets.lock().unwrap_or_else(PoisonError::into_inner);
        self.evict_expired(&mut buckets, now);

        let entry = buckets.by_client.entry(key).or_insert(WindowCount {
            started_at: now,
            count: 0,
        });
        if now.duration_since(entry.started_at) >= self.window {
            entry.started_at = now;
            entry.count = 0;
        }
        if entry.count >= self.limit {
            return false;
        }
        entry.count += 1;
        true
    }

    /// Drops clients whose window has ended, at most once per window, so memory stays bounded
    /// by the number of clients seen in roughly the last two windows.
    fn evict_expired(&self, buckets: &mut Buckets, now: Instant) {
        if now.duration_since(buckets.last_sweep) < self.window {
            return;
        }
        let window = self.window;
        buckets
            .by_client
            .retain(|_, counted| now.duration_since(counted.started_at) < window);
        buckets.last_sweep = now;
    }
}

/// Axum middleware: counts the request against its client and answers 429 `rate_limited`
/// once the limit for the current window is exceeded.
pub async fn rate_limit(State(limiter): State<RateLimiter>, req: Request, next: Next) -> Response {
    let key = client_key(&req);
    if !limiter.try_acquire(key, Instant::now()) {
        return AppError::new(ErrorCode::RateLimited, "too many requests, retry later")
            .into_response();
    }
    next.run(req).await
}

fn client_key(req: &Request) -> ClientKey {
    if let Some(install_id) = install_id(req.headers()) {
        return ClientKey::Install(install_id);
    }
    match req.extensions().get::<ConnectInfo<SocketAddr>>() {
        Some(ConnectInfo(addr)) => ClientKey::Ip(addr.ip()),
        None => ClientKey::Unknown,
    }
}

fn install_id(headers: &HeaderMap) -> Option<String> {
    let value = headers.get(INSTALL_ID_HEADER)?.to_str().ok()?.trim();
    if value.is_empty() || value.len() > MAX_INSTALL_ID_LEN {
        return None;
    }
    Some(value.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn install(id: &str) -> ClientKey {
        ClientKey::Install(id.to_owned())
    }

    fn tracked_clients(limiter: &RateLimiter) -> usize {
        limiter.buckets.lock().unwrap().by_client.len()
    }

    #[test]
    fn limit_resets_when_window_elapses() {
        let limiter = RateLimiter::new(2, Duration::from_secs(60));
        let start = Instant::now();

        assert!(limiter.try_acquire(install("a"), start));
        assert!(limiter.try_acquire(install("a"), start));
        assert!(!limiter.try_acquire(install("a"), start + Duration::from_secs(59)));
        assert!(limiter.try_acquire(install("a"), start + Duration::from_secs(60)));
    }

    #[test]
    fn expired_clients_are_evicted() {
        let limiter = RateLimiter::new(5, Duration::from_secs(60));
        let start = Instant::now();
        for id in ["a", "b", "c"] {
            assert!(limiter.try_acquire(install(id), start));
        }
        assert_eq!(tracked_clients(&limiter), 3);

        // One window later the old entries are swept; only the new caller remains.
        assert!(limiter.try_acquire(install("d"), start + Duration::from_secs(61)));
        assert_eq!(tracked_clients(&limiter), 1);
    }

    #[test]
    fn install_id_that_looks_like_ip_does_not_share_ip_bucket() {
        let limiter = RateLimiter::new(1, Duration::from_secs(60));
        let now = Instant::now();
        assert!(limiter.try_acquire(ClientKey::Ip("10.0.0.1".parse().unwrap()), now));
        assert!(limiter.try_acquire(install("10.0.0.1"), now));
    }

    #[test]
    fn blank_or_oversized_install_id_is_ignored() {
        for value in ["", "   ", &"x".repeat(MAX_INSTALL_ID_LEN + 1)] {
            let mut headers = HeaderMap::new();
            headers.insert(INSTALL_ID_HEADER, value.parse().unwrap());
            assert_eq!(install_id(&headers), None, "{value:?}");
        }
        let mut headers = HeaderMap::new();
        headers.insert(INSTALL_ID_HEADER, " abc ".parse().unwrap());
        assert_eq!(install_id(&headers).as_deref(), Some("abc"));
    }
}
