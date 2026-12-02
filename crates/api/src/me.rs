//! Install identity and VIP status route `GET /v1/me` (R-06, decision #52).

use std::time::{Duration, Instant};

use axum::extract::Extension;
use axum::http::HeaderMap;
use axum::routing::get;
use axum::{Json, Router};
use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::billing::play::PlayClient;
use crate::billing::verify::{RequeryOutcome, refresh_subscription};
use crate::billing::{ME_RATE_LIMIT_PER_MIN, rate_limiter};
use crate::config::{BillingRefSecret, Config};
use crate::error::{AppError, ErrorCode};
use crate::installs::{self, CurrentSubscription};
use crate::ratelimit::{INSTALL_ID_HEADER, rate_limit};

/// Upper bound on the Play re-query inside `/v1/me` (decision #52). Past it the request answers
/// from the DB; the timed-out attempt starts the per-token backoff.
pub(crate) const ME_REQUERY_DEADLINE: Duration = Duration::from_secs(3);

/// `GET /me` (relative to `/v1`), limited per install. Only the route is limited, not `/healthz`.
pub(crate) fn router(config: &Config) -> Router {
    Router::new()
        .route("/me", get(get_me))
        .route_layer(axum::middleware::from_fn_with_state(
            rate_limiter(ME_RATE_LIMIT_PER_MIN, config),
            rate_limit,
        ))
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
        let now = OffsetDateTime::now_utc();
        if needs_requery(current, now, play.requery_ttl_secs)
            && requery_within_deadline(&pool, &play, current).await?
        {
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

/// Re-queries Play for a due subscription. Returns `true` only when the row was refreshed and
/// must be read again. The single-flight ticket is held for the whole call, so a timeout or a
/// cancelled request frees it.
async fn requery_within_deadline(
    pool: &PgPool,
    play: &PlayClient,
    current: &CurrentSubscription,
) -> Result<bool, AppError> {
    let Some(_ticket) = play.begin_requery(&current.token, Instant::now()) else {
        return Ok(false);
    };
    match tokio::time::timeout(
        ME_REQUERY_DEADLINE,
        refresh_subscription(pool, play, current),
    )
    .await
    {
        Ok(outcome) => Ok(matches!(outcome?, RequeryOutcome::Refreshed)),
        Err(_elapsed) => {
            play.note_requery_failure(&current.token, Instant::now());
            Ok(false)
        }
    }
}

/// A stored row is re-queried when it is stale (older than the TTL). An expired row is also
/// re-queried, but only while no check has happened since it expired. Otherwise every request
/// from a lapsed user would call Play forever.
pub(crate) fn needs_requery(
    current: &CurrentSubscription,
    now: OffsetDateTime,
    ttl_secs: u64,
) -> bool {
    let age_secs = (now - current.last_verified_at).whole_seconds();
    if u64::try_from(age_secs).is_ok_and(|age| age >= ttl_secs) {
        return true;
    }
    if current.active {
        return false;
    }
    // `expires_at_unix` is rounded to the nearest second by SQL. The 1 s margin keeps a check written
    // just after expiry from looking unconfirmed, which would re-query on every request.
    OffsetDateTime::from_unix_timestamp(current.expires_at_unix)
        .is_ok_and(|expires_at| current.last_verified_at < expires_at - time::Duration::seconds(1))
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

    const TTL: u64 = 21_600;
    const EXPIRES_UNIX: i64 = 1_800_000_000;

    fn now() -> OffsetDateTime {
        OffsetDateTime::from_unix_timestamp(EXPIRES_UNIX).unwrap()
    }

    /// `verified_secs_before_now` is how long ago the row was last checked against Play.
    fn row(
        active: bool,
        expires_offset: i64,
        verified_secs_before_now: i64,
    ) -> CurrentSubscription {
        CurrentSubscription {
            product_id: "vip_yearly".to_owned(),
            token: "tok".to_owned(),
            last_verified_at: now() - time::Duration::seconds(verified_secs_before_now),
            expires_at_unix: EXPIRES_UNIX + expires_offset,
            will_renew: Some(true),
            active,
        }
    }

    #[test]
    fn active_fresh_row_is_served_from_db() {
        assert!(!needs_requery(&row(true, 1_000, 60), now(), TTL));
    }

    #[test]
    fn active_stale_row_is_requeried_after_the_ttl() {
        assert!(!needs_requery(
            &row(true, 1_000, TTL as i64 - 1),
            now(),
            TTL
        ));
        assert!(needs_requery(&row(true, 1_000, TTL as i64), now(), TTL));
    }

    #[test]
    fn expired_row_never_checked_since_expiry_is_requeried() {
        // Expired 100 s ago, last checked 200 s ago (before it expired).
        assert!(needs_requery(&row(false, -100, 200), now(), TTL));
    }

    #[test]
    fn expired_row_checked_since_expiry_waits_for_the_ttl() {
        // Expired 100 s ago, checked 50 s ago: Play already said no.
        assert!(!needs_requery(&row(false, -100, 50), now(), TTL));
        assert!(needs_requery(&row(false, -100, TTL as i64), now(), TTL));
    }

    #[test]
    fn check_written_just_after_expiry_is_not_unconfirmed() {
        // refresh writes `last_verified_at` after Play answers; with a whole-second expiry this can
        // land a few hundred ms past `expires_at`. That must not count as "never checked".
        let mut sub = row(false, -100, 0);
        sub.last_verified_at = OffsetDateTime::from_unix_timestamp(EXPIRES_UNIX - 100).unwrap()
            + time::Duration::milliseconds(300);
        assert!(!needs_requery(&sub, now(), TTL));
    }
}
