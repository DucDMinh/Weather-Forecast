//! Google Play Developer API client. Errors never carry URLs, credentials or response bodies.

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use reqwest::{Client, StatusCode, Url};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;
use yup_oauth2::{
    DefaultHyperClientBuilder, HyperClientBuilder, ServiceAccountAuthenticator, ServiceAccountKey,
    authenticator::Authenticator,
};

type PlayAuthenticator =
    Authenticator<<DefaultHyperClientBuilder as HyperClientBuilder>::Connector>;

const PLAY_API: &str = "https://androidpublisher.googleapis.com/androidpublisher/v3/";
const PLAY_SCOPE: &str = "https://www.googleapis.com/auth/androidpublisher";
const TIMEOUT: Duration = Duration::from_secs(8);
/// After a failed or empty re-query, the same token is not sent to Play again for this long.
pub(crate) const REQUERY_FAILURE_BACKOFF: Duration = Duration::from_secs(300);
/// Cap on remembered failures. A full map stops recording new ones instead of growing; the
/// tracked tokens are real subscription rows, so this bound is rarely reached.
const REQUERY_TRACKED_MAX: usize = 4_096;

#[derive(Clone)]
pub struct PlayClient {
    http: Client,
    base_url: Url,
    package: String,
    credentials: Option<PlayAuthenticator>,
    pub(crate) requery_ttl_secs: u64,
    requery: Arc<Mutex<RequeryGate>>,
}

/// In-process state for `/v1/me` re-queries, keyed by a hash of the purchase token so raw tokens
/// are never held as map keys. Lives in memory on purpose: no migration, and a restart only
/// clears backoff.
#[derive(Default)]
struct RequeryGate {
    failed_until: HashMap<String, Instant>,
    in_flight: HashSet<String>,
}

/// Holds the single-flight slot for one token. Dropping it (including when the request future is
/// cancelled by a timeout) frees the slot.
pub(crate) struct RequeryTicket {
    gate: Arc<Mutex<RequeryGate>>,
    key: String,
}

impl Drop for RequeryTicket {
    fn drop(&mut self) {
        lock(&self.gate).in_flight.remove(&self.key);
    }
}

fn lock(gate: &Mutex<RequeryGate>) -> std::sync::MutexGuard<'_, RequeryGate> {
    // The gate holds plain collections; a panicked holder cannot leave them inconsistent enough
    // to matter, so keep serving instead of failing every later request.
    gate.lock().unwrap_or_else(PoisonError::into_inner)
}

fn token_key(token: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(token.as_bytes()))
}

#[derive(Debug)]
pub(crate) enum PlayError {
    InvalidPurchase,
    Unavailable,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Purchase {
    subscription_state: SubscriptionState,
    acknowledgement_state: Option<AcknowledgementState>,
    #[serde(default)]
    line_items: Vec<LineItem>,
    pub linked_purchase_token: Option<String>,
}

#[derive(Deserialize)]
enum SubscriptionState {
    #[serde(rename = "SUBSCRIPTION_STATE_PENDING")]
    Pending,
    #[serde(rename = "SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED")]
    PendingCanceled,
    #[serde(rename = "SUBSCRIPTION_STATE_ACTIVE")]
    Active,
    #[serde(rename = "SUBSCRIPTION_STATE_IN_GRACE_PERIOD")]
    GracePeriod,
    #[serde(rename = "SUBSCRIPTION_STATE_CANCELED")]
    Canceled,
    #[serde(rename = "SUBSCRIPTION_STATE_PAUSED")]
    Paused,
    #[serde(rename = "SUBSCRIPTION_STATE_ON_HOLD")]
    OnHold,
    #[serde(rename = "SUBSCRIPTION_STATE_EXPIRED")]
    Expired,
}

#[derive(Deserialize)]
enum AcknowledgementState {
    #[serde(rename = "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED")]
    Acknowledged,
    #[serde(rename = "ACKNOWLEDGEMENT_STATE_PENDING")]
    Pending,
    #[serde(other)]
    Unspecified,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LineItem {
    product_id: String,
    expiry_time: Option<String>,
    auto_renewing_plan: Option<AutoRenewingPlan>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AutoRenewingPlan {
    auto_renew_enabled: bool,
}

pub(crate) struct Subscription {
    pub product_id: String,
    pub expires_at: OffsetDateTime,
    pub will_renew: bool,
    pub acknowledged: bool,
    pub needs_acknowledgement: bool,
}

impl Purchase {
    pub(crate) fn subscription(&self) -> Result<Option<Subscription>, PlayError> {
        use SubscriptionState::*;
        if matches!(self.subscription_state, Pending | PendingCanceled) {
            return Ok(None);
        }

        let mut current = None;
        for item in &self.line_items {
            // Deferred replacement items do not have an expiry until they take effect.
            let Some(expiry) = &item.expiry_time else {
                continue;
            };
            let expiry =
                OffsetDateTime::parse(expiry, &Rfc3339).map_err(|_| PlayError::Unavailable)?;
            if current.is_none_or(|(_, date)| expiry > date) {
                current = Some((item, expiry));
            }
        }
        let (item, expiry) = current.ok_or(PlayError::Unavailable)?;
        let now = OffsetDateTime::now_utc();
        let grants_access = matches!(self.subscription_state, Active | GracePeriod | Canceled);
        let acknowledged = matches!(
            self.acknowledgement_state,
            Some(AcknowledgementState::Acknowledged)
        );
        Ok(Some(Subscription {
            product_id: item.product_id.clone(),
            expires_at: if grants_access {
                expiry
            } else {
                expiry.min(now)
            },
            will_renew: item
                .auto_renewing_plan
                .as_ref()
                .is_some_and(|plan| plan.auto_renew_enabled),
            acknowledged,
            needs_acknowledgement: grants_access && expiry > now && !acknowledged,
        }))
    }
}

impl PlayClient {
    pub async fn new(
        package: String,
        key: ServiceAccountKey,
        requery_ttl_secs: u64,
    ) -> anyhow::Result<Self> {
        Self::with_base_url(
            package,
            key,
            requery_ttl_secs,
            Url::parse(PLAY_API).expect("fixed Play API URL"),
        )
        .await
    }

    pub(crate) async fn with_base_url(
        package: String,
        key: ServiceAccountKey,
        requery_ttl_secs: u64,
        base_url: Url,
    ) -> anyhow::Result<Self> {
        let credentials = ServiceAccountAuthenticator::builder(key)
            .build()
            .await
            .map_err(|_| anyhow::anyhow!("could not initialize Google Play credentials"))?;
        let http = Client::builder()
            .timeout(TIMEOUT)
            .redirect(reqwest::redirect::Policy::none())
            .build()?;
        Ok(Self {
            http,
            base_url,
            package,
            credentials: Some(credentials),
            requery_ttl_secs,
            requery: Arc::default(),
        })
    }

    #[cfg(test)]
    pub(super) fn mock(base_url: Url, requery_ttl_secs: u64) -> Self {
        Self {
            http: Client::new(),
            base_url,
            package: "app.liveweather.android".to_owned(),
            credentials: None,
            requery_ttl_secs,
            requery: Arc::default(),
        }
    }

    /// Starts a re-query for `token` unless the token is in failure backoff or another re-query
    /// for it is already in flight. `None` means the caller must answer from the DB.
    pub(crate) fn begin_requery(&self, token: &str, now: Instant) -> Option<RequeryTicket> {
        let key = token_key(token);
        let mut gate = lock(&self.requery);
        if gate
            .failed_until
            .get(&key)
            .is_some_and(|until| now < *until)
        {
            return None;
        }
        if !gate.in_flight.insert(key.clone()) {
            return None;
        }
        Some(RequeryTicket {
            gate: Arc::clone(&self.requery),
            key,
        })
    }

    /// Starts the backoff window for `token` after a failed, timed-out or empty re-query.
    pub(crate) fn note_requery_failure(&self, token: &str, now: Instant) {
        let key = token_key(token);
        let mut gate = lock(&self.requery);
        gate.failed_until.retain(|_, until| now < *until);
        let has_room = gate.failed_until.len() < REQUERY_TRACKED_MAX;
        if has_room || gate.failed_until.contains_key(&key) {
            gate.failed_until.insert(key, now + REQUERY_FAILURE_BACKOFF);
        }
    }

    #[cfg(test)]
    fn tracked_failures(&self) -> usize {
        lock(&self.requery).failed_until.len()
    }

    /// Test seam: lets a test make the next re-query go to Play again without waiting 300 s.
    #[cfg(test)]
    pub(crate) fn forget_requery_backoff(&self) {
        lock(&self.requery).failed_until.clear();
    }

    async fn access_token(&self) -> Result<String, PlayError> {
        #[cfg(test)]
        if self.credentials.is_none() {
            return Ok("mock-play-access".to_owned());
        }
        let credentials = self.credentials.as_ref().expect("Play credentials");
        tokio::time::timeout(TIMEOUT, credentials.token(&[PLAY_SCOPE]))
            .await
            .map_err(|_| PlayError::Unavailable)?
            .map_err(|_| PlayError::Unavailable)?
            .token()
            .map(str::to_owned)
            .ok_or(PlayError::Unavailable)
    }

    pub(crate) async fn purchase(&self, token: &str) -> Result<Purchase, PlayError> {
        let mut url = self.base_url.clone();
        url.path_segments_mut()
            .expect("HTTP base URL")
            .pop_if_empty()
            .extend([
                "applications",
                &self.package,
                "purchases",
                "subscriptionsv2",
                "tokens",
                token,
            ]);
        let response = self
            .http
            .get(url)
            .bearer_auth(self.access_token().await?)
            .send()
            .await
            .map_err(|_| PlayError::Unavailable)?;
        match response.status() {
            StatusCode::BAD_REQUEST | StatusCode::NOT_FOUND | StatusCode::GONE => {
                Err(PlayError::InvalidPurchase)
            }
            status if status.is_success() => {
                response.json().await.map_err(|_| PlayError::Unavailable)
            }
            _ => Err(PlayError::Unavailable),
        }
    }

    pub(crate) async fn acknowledge(&self, product: &str, token: &str) -> Result<(), PlayError> {
        let mut url = self.base_url.clone();
        let action = format!("{token}:acknowledge");
        url.path_segments_mut()
            .expect("HTTP base URL")
            .pop_if_empty()
            .extend([
                "applications",
                &self.package,
                "purchases",
                "subscriptions",
                product,
                "tokens",
                &action,
            ]);
        let response = self
            .http
            .post(url)
            .bearer_auth(self.access_token().await?)
            .json(&serde_json::json!({}))
            .send()
            .await
            .map_err(|_| PlayError::Unavailable)?;
        if response.status().is_success() {
            return Ok(());
        }
        // A client or a previous attempt may have acknowledged the same purchase.
        if matches!(
            response.status(),
            StatusCode::BAD_REQUEST | StatusCode::CONFLICT
        ) && matches!(
            self.purchase(token).await?.acknowledgement_state,
            Some(AcknowledgementState::Acknowledged)
        ) {
            return Ok(());
        }
        Err(PlayError::Unavailable)
    }
}

#[cfg(test)]
mod requery_gate_tests {
    use super::*;

    fn client() -> PlayClient {
        PlayClient::mock(Url::parse("http://127.0.0.1:1/").unwrap(), 21_600)
    }

    #[test]
    fn failed_requery_is_blocked_until_the_backoff_window_ends() {
        let play = client();
        let failed_at = Instant::now();
        play.note_requery_failure("tok", failed_at);

        assert!(play.begin_requery("tok", failed_at).is_none());
        assert!(
            play.begin_requery("tok", failed_at + Duration::from_secs(299))
                .is_none()
        );
        assert!(
            play.begin_requery("tok", failed_at + REQUERY_FAILURE_BACKOFF)
                .is_some()
        );
        assert!(play.begin_requery("other", failed_at).is_some());
    }

    #[test]
    fn only_one_requery_per_token_is_in_flight_and_the_guard_releases_on_drop() {
        let play = client();
        let now = Instant::now();
        let ticket = play
            .begin_requery("tok", now)
            .expect("first re-query starts");

        assert!(play.begin_requery("tok", now).is_none());
        assert!(play.begin_requery("other", now).is_some());
        drop(ticket);
        assert!(play.begin_requery("tok", now).is_some());
    }

    #[test]
    fn failure_map_is_capped_and_sweeps_expired_entries() {
        let play = client();
        let now = Instant::now();
        for n in 0..REQUERY_TRACKED_MAX + 10 {
            play.note_requery_failure(&format!("tok-{n}"), now);
        }
        assert_eq!(play.tracked_failures(), REQUERY_TRACKED_MAX);

        // Entries whose window has ended are dropped on the next failure.
        play.note_requery_failure("fresh", now + REQUERY_FAILURE_BACKOFF);
        assert_eq!(play.tracked_failures(), 1);
    }
}
