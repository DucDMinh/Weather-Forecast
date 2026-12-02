//! In-memory weather cache (R-03, API_SPEC §3.2).
//!
//! - Key = (lat, lon rounded to 2 decimals ≈ 1.1 km, lang), so nearby requests share one entry.
//! - TTL comes from `WEATHER_CACHE_TTL_SECS` via [`Config::cache_ttl`].
//! - Upstream failure with an old entry (even past TTL) serves it marked `stale`.
//! - Concurrent requests for the same key trigger one upstream fetch (single-flight) to protect
//!   the OWM quota. Callers that queued behind a fetch reuse its outcome, success or failure.
//!
//! - At most `WEATHER_CACHE_MAX_ENTRIES` keys ([`Config::cache_max_entries`]). When full, keys
//!   not requested within TTL go first, then the least recently used; see `make_room`.

use std::collections::HashMap;
use std::num::NonZeroUsize;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use crate::config::{Config, DEFAULT_WEATHER_CACHE_MAX_ENTRIES};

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
    max_entries: usize,
    slots: Mutex<HashMap<CacheKey, TrackedSlot<T, E>>>,
}

struct TrackedSlot<T, E> {
    slot: Arc<Slot<T, E>>,
    /// Time of the latest lookup for this key; drives eviction in `make_room`.
    last_used: Instant,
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
            max_entries: DEFAULT_WEATHER_CACHE_MAX_ENTRIES.get(),
            slots: Mutex::new(HashMap::new()),
        }
    }

    pub fn with_max_entries(mut self, max_entries: NonZeroUsize) -> Self {
        self.max_entries = max_entries.get();
        self
    }

    pub fn from_config(config: &Config) -> Self {
        Self::new(config.cache_ttl).with_max_entries(config.cache_max_entries)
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
        let now = Instant::now();
        let mut slots = self.slots.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(tracked) = slots.get_mut(&key) {
            tracked.last_used = now;
            return Arc::clone(&tracked.slot);
        }
        if slots.len() >= self.max_entries {
            self.make_room(&mut slots, now);
        }
        let slot = Arc::new(Slot {
            completed_fetches: AtomicU64::new(0),
            state: tokio::sync::Mutex::new(SlotState {
                entry: None,
                last_error: None,
            }),
        });
        let tracked = TrackedSlot {
            slot: Arc::clone(&slot),
            last_used: now,
        };
        slots.insert(key, tracked);
        slot
    }

    /// Frees space in a full map before a new key is inserted.
    ///
    /// "Expired" here means *not requested within TTL*, not "data older than TTL": a hot key
    /// whose upstream keeps failing holds old data, yet it is exactly the entry the stale
    /// fallback must keep. So every idle key unused for a TTL is dropped, then (if still full)
    /// the least recently used idle key. A slot still referenced outside the map has a fetch
    /// in flight or queued; it is never evicted, otherwise a new caller would start a second
    /// fetch for the same key. If every slot is busy the map briefly exceeds the cap by at
    /// most the number of in-flight fetches.
    fn make_room(&self, slots: &mut HashMap<CacheKey, TrackedSlot<T, E>>, now: Instant) {
        let idle = |tracked: &TrackedSlot<T, E>| Arc::strong_count(&tracked.slot) == 1;
        slots.retain(|_, tracked| {
            !(idle(tracked) && now.duration_since(tracked.last_used) >= self.ttl)
        });
        // Loop (not a single removal) so a map pushed over the cap while fetches were in
        // flight shrinks back once those slots go idle.
        while slots.len() >= self.max_entries {
            let least_recently_used = slots
                .iter()
                .filter(|(_, tracked)| idle(tracked))
                .min_by_key(|(_, tracked)| tracked.last_used)
                .map(|(key, _)| key.clone());
            let Some(key) = least_recently_used else {
                return;
            };
            slots.remove(&key);
        }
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
        for tracked in slots.values() {
            let mut state = tracked.slot.state.try_lock().expect("no fetch in flight");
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
        let default = Config::from_lookup(|name| match name {
            "GEONAMES_PATH" | "OWM_API_KEY" => Some("g".into()),
            _ => None,
        });
        assert_eq!(
            TestCache::from_config(&default.unwrap()).ttl,
            Duration::from_secs(600)
        );

        let custom = Config::from_lookup(|name| match name {
            "GEONAMES_PATH" | "OWM_API_KEY" => Some("g".into()),
            "WEATHER_CACHE_TTL_SECS" => Some("42".into()),
            "WEATHER_CACHE_MAX_ENTRIES" => Some("7".into()),
            _ => None,
        });
        let custom = TestCache::from_config(&custom.unwrap());
        assert_eq!(custom.ttl, Duration::from_secs(42));
        assert_eq!(custom.max_entries, 7);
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

    fn capped(max_entries: usize) -> TestCache {
        TestCache::new(TTL).with_max_entries(NonZeroUsize::new(max_entries).unwrap())
    }

    fn city(n: u32) -> CacheKey {
        CacheKey::new(f64::from(n), 0.0, "en")
    }

    fn is_cached(cache: &TestCache, key: &CacheKey) -> bool {
        cache.slots.lock().unwrap().contains_key(key)
    }

    fn cached_keys(cache: &TestCache) -> usize {
        cache.slots.lock().unwrap().len()
    }

    /// Fake clock: marks `key` as last requested more than one TTL ago.
    fn backdate_use(cache: &TestCache, key: &CacheKey) {
        let mut slots = cache.slots.lock().unwrap();
        slots.get_mut(key).expect("key cached").last_used = Instant::now()
            .checked_sub(cache.ttl + Duration::from_secs(1))
            .expect("monotonic clock older than TTL");
    }

    #[tokio::test]
    async fn full_cache_drops_every_key_unused_within_ttl_first() {
        let cache = capped(3);
        let calls = AtomicUsize::new(0);
        for n in 1..=3 {
            cache
                .get_or_fetch(city(n), || upstream(&calls, Ok(n)))
                .await
                .unwrap();
        }
        backdate_use(&cache, &city(1));
        backdate_use(&cache, &city(2));

        cache
            .get_or_fetch(city(4), || upstream(&calls, Ok(4)))
            .await
            .unwrap();
        assert_eq!(cached_keys(&cache), 2);
        assert!(is_cached(&cache, &city(3)) && is_cached(&cache, &city(4)));
    }

    #[tokio::test]
    async fn full_cache_evicts_least_recently_used_when_nothing_expired() {
        let cache = capped(2);
        let calls = AtomicUsize::new(0);
        for n in 1..=2 {
            cache
                .get_or_fetch(city(n), || upstream(&calls, Ok(n)))
                .await
                .unwrap();
        }
        // Cache hit refreshes city 1, leaving city 2 as least recently used.
        cache
            .get_or_fetch(city(1), || upstream(&calls, Ok(9)))
            .await
            .unwrap();

        cache
            .get_or_fetch(city(3), || upstream(&calls, Ok(3)))
            .await
            .unwrap();
        assert_eq!(cached_keys(&cache), 2);
        assert!(is_cached(&cache, &city(1)) && !is_cached(&cache, &city(2)));
    }

    #[tokio::test]
    async fn hot_key_served_stale_survives_eviction_and_stays_stale_servable() {
        let cache = capped(2);
        let calls = AtomicUsize::new(0);
        cache
            .get_or_fetch(city(1), || upstream(&calls, Ok(1)))
            .await
            .unwrap();
        expire_all(&cache);
        cache
            .get_or_fetch(city(2), || upstream(&calls, Ok(2)))
            .await
            .unwrap();
        let stale = Ok(Cached {
            value: 1,
            stale: true,
        });
        let failed = cache
            .get_or_fetch(city(1), || upstream(&calls, Err("down")))
            .await;
        assert_eq!(failed, stale);

        cache
            .get_or_fetch(city(3), || upstream(&calls, Ok(3)))
            .await
            .unwrap();
        let failed_again = cache
            .get_or_fetch(city(1), || upstream(&calls, Err("down")))
            .await;
        assert_eq!(failed_again, stale);
    }

    #[tokio::test]
    async fn key_with_fetch_in_flight_is_not_evicted() {
        let cache = capped(1);
        // Channels (not sleeps) pin the interleaving: city 2 is inserted strictly while the
        // city 1 fetch is in flight, and city 1 completes only afterwards.
        let (started_tx, started_rx) = tokio::sync::oneshot::channel();
        let (release_tx, release_rx) = tokio::sync::oneshot::channel();
        let (first, second) = tokio::join!(
            cache.get_or_fetch(city(1), || async move {
                started_tx.send(()).unwrap();
                release_rx.await.unwrap();
                Ok(1)
            }),
            async {
                started_rx.await.unwrap();
                let second = cache.get_or_fetch(city(2), || async { Ok(2) }).await;
                release_tx.send(()).unwrap();
                second
            },
        );
        assert_eq!((first.unwrap().value, second.unwrap().value), (1, 2));
        assert!(is_cached(&cache, &city(1)));
        assert_eq!(
            cached_keys(&cache),
            2,
            "over cap while city 1 was in flight"
        );

        // Once idle again, the next insert shrinks the map back to the cap.
        cache
            .get_or_fetch(city(3), || async { Ok(3) })
            .await
            .unwrap();
        assert_eq!(cached_keys(&cache), 1);
    }

    #[test]
    fn get_or_fetch_future_is_send() {
        fn assert_send<F: Send>(_: F) {}
        let cache = TestCache::new(TTL);
        assert_send(cache.get_or_fetch(hanoi(), || async { Ok(1) }));
    }
}
