//! Google Play Developer API client. Errors never carry URLs, credentials or response bodies.

use std::time::Duration;

use reqwest::{Client, StatusCode, Url};
use serde::Deserialize;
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

#[derive(Clone)]
pub struct PlayClient {
    http: Client,
    base_url: Url,
    package: String,
    credentials: Option<PlayAuthenticator>,
    pub(crate) requery_ttl_secs: u64,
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
        }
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
