//! In-memory weather cache (R-03, API_SPEC §3.2).
//!
//! - Key = (lat, lon rounded to 2 decimals ≈ 1.1 km, lang), so nearby requests share one entry.
//! - TTL comes from `WEATHER_CACHE_TTL_SECS` via [`Config::cache_ttl`].
//! - Upstream failure with an old entry (even past TTL) serves it marked `stale`.
//! - Concurrent requests for the same key trigger one upstream fetch (single-flight) to protect
//!   the OWM quota. Callers that queued behind a fetch reuse its outcome, success or failure.
//!
//! Entries are never evicted: stale fallback needs old data to stay available.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use crate::config::Config;

/// Cache key: coordinates stored as integer hundredths of a degree so rounding is exact
/// (and `-0.0`/`0.0` collapse to the same key).
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct CacheKey {
    lat_hundredths: i32,
    lon_hundredths: i32,
    lang: String,
}

impl CacheKey {
    /// `lang` must already be the app language after fallback (normalized by the caller).
    pub fn new(lat: f64, lon: f64, lang: &str) -> Self {
        Self {
            lat_hundredths: to_hundredths(lat),
            lon_hundredths: to_hundredths(lon),
            lang: lang.to_owned(),
        }
    }

    /// Rounded latitude: the value to send upstream and return in the response.
    pub fn lat(&self) -> f64 {
        f64::from(self.lat_hundredths) / 100.0
    }

    /// Rounded longitude: the value to send upstream and return in the response.
    pub fn lon(&self) -> f64 {
        f64::from(self.lon_hundredths) / 100.0
    }

    pub fn lang(&self) -> &str {
        &self.lang
    }
}

fn to_hundredths(degrees: f64) -> i32 {
    (degrees * 100.0).round() as i32
}

/// Value returned by the cache. `stale` = upstream failed and this is an entry older than TTL.
#[derive(Debug, Clone, PartialEq)]
pub struct Cached<T> {
    pub value: T,
    pub stale: bool,
}

/// Generic over payload `T` and fetch error `E`; both are cloned to share one fetch's outcome.
pub struct WeatherCache<T, E> {
    ttl: Duration,
    slots: Mutex<HashMap<CacheKey, Arc<Slot<T, E>>>>,
}

struct Slot<T, E> {
    /// Incremented (while `state` is locked) each time a fetch completes. A caller compares it
    /// before and after waiting for the lock to know whether a fetch finished in between.
    completed_fetches: AtomicU64,
    state: tokio::sync::Mutex<SlotState<T, E>>,
}

struct SlotState<T, E> {
    entry: Option<Entry<T>>,
    /// Error of the most recent fetch; `None` once a fetch succeeds.
    last_error: Option<E>,
}

struct Entry<T> {
    value: T,
    fetched_at: Instant,
}

impl<T: Clone, E: Clone> WeatherCache<T, E> {
    pub fn new(ttl: Duration) -> Self {
        Self {
            ttl,
            slots: Mutex::new(HashMap::new()),
        }
    }

    pub fn from_config(config: &Config) -> Self {
        Self::new(config.cache_ttl)
    }

    /// Returns the cached value for `key` if within TTL; otherwise calls `fetch` (at most one
    /// in flight per key). On fetch error, returns the old entry as `stale` or the original error.
    pub async fn get_or_fetch<F, Fut>(&self, key: CacheKey, fetch: F) -> Result<Cached<T>, E>
    where
        F: FnOnce() -> Fut,
        Fut: Future<Output = Result<T, E>>,
    {
        let slot = self.slot(key);
        let fetches_before_wait = slot.completed_fetches.load(Ordering::SeqCst);
        let mut state = slot.state.lock().await;

        if let Some(hit) = state.fresh(self.ttl) {
            return Ok(hit);
        }
        if slot.completed_fetches.load(Ordering::SeqCst) != fetches_before_wait
            && let Some(shared) = state.outcome_of_last_fetch()
        {
            return shared;
        }

        let outcome = fetch().await;
        // Bump before the lock is released so queued callers see this fetch as completed.
        slot.completed_fetches.fetch_add(1, Ordering::SeqCst);
        state.record(outcome)
    }

    // Sync on purpose: the std map lock must never be held across an `.await` (keeps the
    // `get_or_fetch` future `Send` for axum handlers).
    fn slot(&self, key: CacheKey) -> Arc<Slot<T, E>> {
        let mut slots = self.slots.lock().unwrap_or_else(PoisonError::into_inner);
        let slot = slots.entry(key).or_insert_with(|| {
            Arc::new(Slot {
                completed_fetches: AtomicU64::new(0),
                state: tokio::sync::Mutex::new(SlotState {
                    entry: None,
                    last_error: None,
                }),
            })
        });
        Arc::clone(slot)
    }
}

impl<T: Clone, E: Clone> SlotState<T, E> {
    fn fresh(&self, ttl: Duration) -> Option<Cached<T>> {
        match &self.entry {
            Some(entry) if entry.fetched_at.elapsed() < ttl => Some(Cached {
                value: entry.value.clone(),
                stale: false,
            }),
            _ => None,
        }
    }

    /// Outcome of the fetch that completed while the caller waited for the lock.
    fn outcome_of_last_fetch(&self) -> Option<Result<Cached<T>, E>> {
        match (&self.last_error, &self.entry) {
            (Some(error), _) => Some(self.stale_or(error.clone())),
            (None, Some(entry)) => Some(Ok(Cached {
                value: entry.value.clone(),
                stale: false,
            })),
            (None, None) => None,
        }
    }

    fn record(&mut self, outcome: Result<T, E>) -> Result<Cached<T>, E> {
        match outcome {
            Ok(value) => {
                self.entry = Some(Entry {
                    value: value.clone(),
                    fetched_at: Instant::now(),
                });
                self.last_error = None;
                Ok(Cached {
                    value,
                    stale: false,
                })
            }
            Err(error) => {
                self.last_error = Some(error.clone());
                self.stale_or(error)
            }
        }
    }

    fn stale_or(&self, error: E) -> Result<Cached<T>, E> {
        match &self.entry {
            Some(entry) => Ok(Cached {
                value: entry.value.clone(),
                stale: true,
            }),
            None => Err(error),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicUsize;

    type TestCache = WeatherCache<u32, &'static str>;

    const TTL: Duration = Duration::from_secs(60);

    fn hanoi() -> CacheKey {
        CacheKey::new(21.0285, 105.8542, "vi")
    }

    /// Fake upstream: counts calls and stays pending briefly so concurrent callers overlap.
    async fn upstream(
        calls: &AtomicUsize,
        result: Result<u32, &'static str>,
    ) -> Result<u32, &'static str> {
        calls.fetch_add(1, Ordering::SeqCst);
        tokio::time::sleep(Duration::from_millis(20)).await;
        result
    }

    /// Fake clock: backdates every entry past TTL instead of sleeping.
    fn expire_all(cache: &TestCache) {
        let slots = cache.slots.lock().unwrap();
        for slot in slots.values() {
            let mut state = slot.state.try_lock().expect("no fetch in flight");
            if let Some(entry) = state.entry.as_mut() {
                entry.fetched_at = Instant::now()
                    .checked_sub(cache.ttl + Duration::from_secs(1))
                    .expect("monotonic clock older than TTL");
            }
        }
    }

    #[test]
    fn nearby_coords_share_a_key_and_lang_separates_keys() {
        let a = CacheKey::new(21.0285, 105.8542, "vi");
        let b = CacheKey::new(21.0301, 105.8499, "vi");
        assert_eq!(a, b);
        assert_eq!((a.lat(), a.lon(), a.lang()), (21.03, 105.85, "vi"));

        assert_ne!(a, CacheKey::new(21.0285, 105.8542, "en"));
        assert_eq!(
            CacheKey::new(-0.001, 0.0, "en"),
            CacheKey::new(0.0, -0.0, "en")
        );
    }

    #[test]
    fn ttl_comes_from_config() {
        let default = Config::from_lookup(|name| (name == "GEONAMES_PATH").then(|| "g".into()));
        assert_eq!(
            TestCache::from_config(&default.unwrap()).ttl,
            Duration::from_secs(600)
        );

        let custom = Config::from_lookup(|name| match name {
            "GEONAMES_PATH" => Some("g".into()),
            "WEATHER_CACHE_TTL_SECS" => Some("42".into()),
            _ => None,
        });
        assert_eq!(
            TestCache::from_config(&custom.unwrap()).ttl,
            Duration::from_secs(42)
        );
    }

    #[tokio::test]
    async fn sequential_calls_within_ttl_fetch_once_and_refetch_after_ttl() {
        let cache = TestCache::new(TTL);
        let calls = AtomicUsize::new(0);

        let first = cache
            .get_or_fetch(hanoi(), || upstream(&calls, Ok(1)))
            .await;
        let second = cache
            .get_or_fetch(hanoi(), || upstream(&calls, Ok(2)))
            .await;
        assert_eq!(calls.load(Ordering::SeqCst), 1);
        assert_eq!(
            first,
            Ok(Cached {
                value: 1,
                stale: false
            })
        );
        assert_eq!(
            second,
            Ok(Cached {
                value: 1,
                stale: false
            })
        );

        expire_all(&cache);
        let third = cache
            .get_or_fetch(hanoi(), || upstream(&calls, Ok(3)))
            .await;
        assert_eq!(calls.load(Ordering::SeqCst), 2);
        assert_eq!(
            third,
            Ok(Cached {
                value: 3,
                stale: false
            })
        );
    }

    #[tokio::test]
    async fn concurrent_calls_for_same_key_fetch_once() {
        let cache = TestCache::new(TTL);
        let calls = AtomicUsize::new(0);

        let (a, b) = tokio::join!(
            cache.get_or_fetch(hanoi(), || upstream(&calls, Ok(1))),
            cache.get_or_fetch(hanoi(), || upstream(&calls, Ok(2))),
        );
        assert_eq!(calls.load(Ordering::SeqCst), 1);
        assert_eq!(
            a,
            Ok(Cached {
                value: 1,
                stale: false
            })
        );
        assert_eq!(
            b,
            Ok(Cached {
                value: 1,
                stale: false
            })
        );
    }

    #[tokio::test]
    async fn concurrent_calls_share_a_failed_fetch() {
        let cache = TestCache::new(TTL);
        let calls = AtomicUsize::new(0);

        let (a, b) = tokio::join!(
            cache.get_or_fetch(hanoi(), || upstream(&calls, Err("timeout"))),
            cache.get_or_fetch(hanoi(), || upstream(&calls, Err("timeout"))),
        );
        assert_eq!(calls.load(Ordering::SeqCst), 1);
        assert_eq!(a, Err("timeout"));
        assert_eq!(b, Err("timeout"));
    }

    #[tokio::test]
    async fn fetch_error_serves_old_entry_as_stale_until_next_success() {
        let cache = TestCache::new(TTL);
        let calls = AtomicUsize::new(0);
        cache
            .get_or_fetch(hanoi(), || upstream(&calls, Ok(1)))
            .await
            .unwrap();

        expire_all(&cache);
        let failed = cache
            .get_or_fetch(hanoi(), || upstream(&calls, Err("quota")))
            .await;
        assert_eq!(
            failed,
            Ok(Cached {
                value: 1,
                stale: true
            })
        );

        let recovered = cache
            .get_or_fetch(hanoi(), || upstream(&calls, Ok(2)))
            .await;
        assert_eq!(
            recovered,
            Ok(Cached {
                value: 2,
                stale: false
            })
        );
        assert_eq!(calls.load(Ordering::SeqCst), 3);
    }

    #[tokio::test]
    async fn fetch_error_without_old_entry_returns_original_error() {
        let cache = TestCache::new(TTL);
        let calls = AtomicUsize::new(0);

        let result = cache
            .get_or_fetch(hanoi(), || upstream(&calls, Err("quota")))
            .await;
        assert_eq!(result, Err("quota"));
    }

    #[test]
    fn get_or_fetch_future_is_send() {
        fn assert_send<F: Send>(_: F) {}
        let cache = TestCache::new(TTL);
        assert_send(cache.get_or_fetch(hanoi(), || async { Ok(1) }));
    }
}
