//! Firebase Cloud Messaging HTTP v1 client. Authenticates with the service account (JWT RS256 via
//! yup-oauth2, same as the Play client). Errors never carry URLs, credentials, device tokens or
//! response bodies.

use std::time::Duration;

use reqwest::{Client, Response, StatusCode, Url, redirect::Policy};
use serde::{Deserialize, Serialize};
use yup_oauth2::{
    DefaultHyperClientBuilder, HyperClientBuilder, ServiceAccountAuthenticator, ServiceAccountKey,
    authenticator::Authenticator,
};

use crate::config::Config;

type FcmAuthenticator = Authenticator<<DefaultHyperClientBuilder as HyperClientBuilder>::Connector>;

const FCM_API: &str = "https://fcm.googleapis.com";
const FCM_SCOPE: &str = "https://www.googleapis.com/auth/firebase.messaging";
const TIMEOUT: Duration = Duration::from_secs(8);
/// FCM error code for a device token that is no longer registered (app uninstalled, token rotated).
const UNREGISTERED_CODE: &str = "UNREGISTERED";

/// Result of a delivered-or-rejected send. `InvalidToken` means the caller should delete the
/// device registration; it is never returned for auth or transport failures.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SendOutcome {
    Sent,
    InvalidToken,
}

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum FcmError {
    #[error("FCM disabled: env var {0} is not set")]
    NotConfigured(&'static str),
    #[error("FCM service account is invalid or unusable")]
    Credentials,
    #[error("FCM endpoint URL is invalid")]
    InvalidEndpoint,
    #[error("could not obtain FCM access token")]
    Auth,
    #[error("FCM request failed before a response arrived")]
    Transport,
    #[error("FCM answered with HTTP status {0}")]
    Upstream(u16),
}

/// Sends push messages to FCM. Built once at startup and cloned into handlers.
#[derive(Clone)]
pub struct FcmSender {
    http: Client,
    send_url: Url,
    credentials: FcmAuthenticator,
}

#[derive(Serialize)]
struct SendRequest<'a> {
    message: Message<'a>,
}

#[derive(Serialize)]
struct Message<'a> {
    token: &'a str,
    notification: Notification<'a>,
}

#[derive(Serialize)]
struct Notification<'a> {
    title: &'a str,
    body: &'a str,
}

#[derive(Deserialize)]
struct ErrorEnvelope {
    error: ErrorBody,
}

#[derive(Deserialize)]
struct ErrorBody {
    #[serde(default)]
    details: Vec<ErrorDetail>,
}

#[derive(Deserialize)]
struct ErrorDetail {
    #[serde(rename = "errorCode")]
    error_code: Option<String>,
}

impl FcmSender {
    /// Builds the production sender from `FCM_PROJECT_ID` + `FCM_SERVICE_ACCOUNT_JSON`.
    /// Missing or unusable config returns `Err` so the app still starts without push.
    pub async fn from_config(config: &Config) -> Result<Self, FcmError> {
        let project_id = config
            .fcm_project_id
            .as_deref()
            .ok_or(FcmError::NotConfigured("FCM_PROJECT_ID"))?;
        let account = config
            .fcm_service_account
            .as_ref()
            .ok_or(FcmError::NotConfigured("FCM_SERVICE_ACCOUNT_JSON"))?;
        let key = account.key().map_err(|_| FcmError::Credentials)?;
        let base = Url::parse(FCM_API).expect("fixed FCM API URL");
        Self::with_base_url(project_id, key, base).await
    }

    /// Same as [`Self::from_config`] but with an injectable FCM base URL. The OAuth token endpoint
    /// comes from `key.token_uri`, so tests point both at a local mock server.
    pub async fn with_base_url(
        project_id: &str,
        key: ServiceAccountKey,
        base_url: Url,
    ) -> Result<Self, FcmError> {
        let send_url = send_url(&base_url, project_id)?;
        let credentials = ServiceAccountAuthenticator::builder(key)
            .build()
            .await
            .map_err(|_| FcmError::Credentials)?;
        let http = Client::builder()
            .timeout(TIMEOUT)
            .redirect(Policy::none())
            .build()
            .map_err(|_| FcmError::Transport)?;
        Ok(Self {
            http,
            send_url,
            credentials,
        })
    }

    /// Sends one notification to `device_token`.
    pub async fn send(
        &self,
        device_token: &str,
        title: &str,
        body: &str,
    ) -> Result<SendOutcome, FcmError> {
        let access_token = self.access_token().await?;
        let payload = SendRequest {
            message: Message {
                token: device_token,
                notification: Notification { title, body },
            },
        };
        let response = self
            .http
            .post(self.send_url.clone())
            .bearer_auth(access_token)
            .json(&payload)
            .send()
            .await
            .map_err(|_| FcmError::Transport)?;
        classify_response(response).await
    }

    async fn access_token(&self) -> Result<String, FcmError> {
        tokio::time::timeout(TIMEOUT, self.credentials.token(&[FCM_SCOPE]))
            .await
            .map_err(|_| FcmError::Auth)?
            .map_err(|_| FcmError::Auth)?
            .token()
            .map(str::to_owned)
            .ok_or(FcmError::Auth)
    }
}

/// `{base}/v1/projects/{id}/messages:send`. Segments are pushed rather than joined so the colon
/// in `messages:send` is never read as a URL scheme and the project id is percent-encoded.
fn send_url(base: &Url, project_id: &str) -> Result<Url, FcmError> {
    let mut url = base.clone();
    url.path_segments_mut()
        .map_err(|_| FcmError::InvalidEndpoint)?
        .extend(["v1", "projects", project_id, "messages:send"]);
    Ok(url)
}

async fn classify_response(response: Response) -> Result<SendOutcome, FcmError> {
    let status = response.status();
    if status.is_success() {
        return Ok(SendOutcome::Sent);
    }
    if status == StatusCode::NOT_FOUND {
        return Ok(SendOutcome::InvalidToken);
    }
    let body = response.text().await.unwrap_or_default();
    if has_unregistered_code(&body) {
        return Ok(SendOutcome::InvalidToken);
    }
    Err(FcmError::Upstream(status.as_u16()))
}

/// True when the FCM error body names `UNREGISTERED`. Unparseable bodies are not invalid tokens.
fn has_unregistered_code(body: &str) -> bool {
    serde_json::from_str::<ErrorEnvelope>(body)
        .map(|envelope| {
            envelope
                .error
                .details
                .iter()
                .any(|detail| detail.error_code.as_deref() == Some(UNREGISTERED_CODE))
        })
        .unwrap_or(false)
}
