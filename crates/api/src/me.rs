//! Install identity and VIP status route `GET /v1/me` (R-06, decision #52).

use axum::extract::Extension;
use axum::http::HeaderMap;
use axum::routing::get;
use axum::{Json, Router};
use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::billing::{play::PlayClient, verify::refresh_subscription};
use crate::config::BillingRefSecret;
use crate::error::{AppError, ErrorCode};
use crate::installs::{self, CurrentSubscription};
use crate::ratelimit::INSTALL_ID_HEADER;

pub(crate) fn router() -> Router {
    Router::new().route("/me", get(get_me))
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MeResponse {
    pub vip: Vip,
    pub billing_ref: String,
}

/// Optional fields are omitted (not `null`) when the install has no subscription (R-10).
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Vip {
    pub active: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub product_id: Option<String>,
    /// Unix seconds.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub will_renew: Option<bool>,
}

async fn get_me(
    headers: HeaderMap,
    pool: Option<Extension<PgPool>>,
    secret: Option<Extension<BillingRefSecret>>,
    play: Option<Extension<PlayClient>>,
) -> Result<Json<MeResponse>, AppError> {
    let install_id = parse_install_id(&headers)?;
    let (Some(Extension(pool)), Some(Extension(secret))) = (pool, secret) else {
        return Err(AppError::new(
            ErrorCode::UpstreamUnavailable,
            "billing database is not configured",
        ));
    };
    let billing_ref = installs::billing_ref(&secret, install_id);
    installs::upsert_install(&pool, install_id, &billing_ref)
        .await
        .map_err(database_error)?;
    let mut subscription = installs::current_subscription(&pool, install_id)
        .await
        .map_err(database_error)?;
    if let (Some(Extension(play)), Some(current)) = (play, subscription.as_ref()) {
        let age = OffsetDateTime::now_utc() - current.last_verified_at;
        let stale = u64::try_from(age.whole_seconds())
            .is_ok_and(|seconds| seconds >= play.requery_ttl_secs);
        if (!current.active || stale) && refresh_subscription(&pool, &play, current).await? {
            subscription = installs::current_subscription(&pool, install_id)
                .await
                .map_err(database_error)?;
        }
    }
    Ok(Json(MeResponse {
        vip: vip_from_subscription(subscription),
        billing_ref,
    }))
}

pub(crate) fn parse_install_id(headers: &HeaderMap) -> Result<Uuid, AppError> {
    headers
        .get(INSTALL_ID_HEADER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| Uuid::parse_str(value).ok())
        .ok_or_else(|| {
            AppError::new(
                ErrorCode::InvalidParams,
                "X-Install-Id must be a UUID header",
            )
        })
}

/// Logs only the SQLSTATE to keep query values out of billing logs.
pub(crate) fn database_error(err: sqlx::Error) -> AppError {
    tracing::error!(database_code = ?err.as_database_error().and_then(|error| error.code()), "billing database query failed");
    AppError::new(ErrorCode::UpstreamUnavailable, "database unavailable")
}

pub(crate) fn vip_from_subscription(subscription: Option<CurrentSubscription>) -> Vip {
    match subscription {
        None => Vip {
            active: false,
            product_id: None,
            expires_at: None,
            will_renew: None,
        },
        Some(sub) => Vip {
            active: sub.active,
            product_id: Some(sub.product_id),
            expires_at: Some(sub.expires_at_unix),
            will_renew: sub.will_renew,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn new_install_has_only_active_flag() {
        let vip = vip_from_subscription(None);
        let json = serde_json::to_value(&vip).unwrap();
        assert_eq!(json, serde_json::json!({ "active": false }));
    }

    #[test]
    fn subscription_fields_serialize_camel_case_and_skip_unknown_renewal() {
        let vip = vip_from_subscription(Some(CurrentSubscription {
            product_id: "vip_yearly".to_owned(),
            token: "test-token".to_owned(),
            last_verified_at: OffsetDateTime::UNIX_EPOCH,
            expires_at_unix: 1_800_000_000,
            will_renew: None,
            active: true,
        }));
        let json = serde_json::to_value(&vip).unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "active": true,
                "productId": "vip_yearly",
                "expiresAt": 1_800_000_000
            })
        );
    }
}
