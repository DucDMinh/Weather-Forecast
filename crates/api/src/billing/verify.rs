//! Verify Play purchases and maintain their association with install identities.

use axum::extract::{Extension, rejection::JsonRejection};
use axum::http::HeaderMap;
use axum::routing::post;
use axum::{Json, Router};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::{PgConnection, PgPool};
use std::time::Instant;
use time::OffsetDateTime;
use uuid::Uuid;

use super::play::{PlayClient, PlayError};
use crate::config::BillingRefSecret;
use crate::error::{AppError, ErrorCode};
use crate::installs::{self, CurrentSubscription};
use crate::me::{Vip, database_error, parse_install_id, vip_from_subscription};
use crate::ratelimit::{RateLimiter, rate_limit};

/// `POST /billing/verify` (relative to `/v1`). The limiter is a `route_layer`, so a request over
/// budget is answered 429 before the handler runs and never reaches Play.
pub(super) fn router(limiter: RateLimiter) -> Router {
    Router::new()
        .route("/billing/verify", post(verify))
        .route_layer(axum::middleware::from_fn_with_state(limiter, rate_limit))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct VerifyRequest {
    purchase_token: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct VerifyResponse {
    vip: Vip,
    first_purchase: bool,
}

async fn verify(
    headers: HeaderMap,
    pool: Option<Extension<PgPool>>,
    secret: Option<Extension<BillingRefSecret>>,
    play: Option<Extension<PlayClient>>,
    body: Result<Json<VerifyRequest>, JsonRejection>,
) -> Result<Json<VerifyResponse>, AppError> {
    let install_id = parse_install_id(&headers)?;
    let Json(body) =
        body.map_err(|_| AppError::new(ErrorCode::InvalidParams, "expected a JSON purchaseToken"))?;
    let token = body.purchase_token.as_str();
    if token.trim().is_empty() || token.trim() != token || token.len() > 4096 {
        return Err(play_error(PlayError::InvalidPurchase));
    }
    let (Some(Extension(pool)), Some(Extension(secret)), Some(Extension(play))) =
        (pool, secret, play)
    else {
        return Err(play_error(PlayError::Unavailable));
    };

    let checked_at = OffsetDateTime::now_utc();
    let purchase = play.purchase(token).await.map_err(play_error)?;
    if let Some(mut subscription) = purchase.subscription().map_err(play_error)? {
        let linked_token = purchase.linked_purchase_token.filter(|old| old != token);
        if subscription.needs_acknowledgement {
            play.acknowledge(&subscription.product_id, token)
                .await
                .map_err(play_error)?;
            subscription.acknowledged = true;
        }

        let mut tx = pool.begin().await.map_err(database_error)?;
        let mut locked_tokens = vec![token];
        locked_tokens.extend(linked_token.as_deref());
        // Serialize changes to overlapping Play chains, even when the older row does not exist yet.
        sqlx::query(
            "SELECT pg_advisory_xact_lock(key) FROM (
                 SELECT DISTINCT hashtextextended(value, 0) AS key
                 FROM unnest($1::text[]) AS value ORDER BY key
             ) AS locks",
        )
        .bind(&locked_tokens[..])
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;

        // Before the install row is written: two first verifies of a new install would otherwise race
        // on its unique billing_ref and one would fail.
        lock_install(&mut tx, install_id)
            .await
            .map_err(database_error)?;
        let billing_ref = installs::billing_ref(&secret, install_id);
        installs::upsert_install(&mut *tx, install_id, &billing_ref)
            .await
            .map_err(database_error)?;
        sqlx::query(
            "INSERT INTO play_subscriptions AS existing
                 (token, product_id, install_id, expires_at, will_renew, acknowledged,
                  last_verified_at, superseded_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7,
                     (SELECT purchase_token FROM billing_events WHERE event_key = $8))
             ON CONFLICT (token) DO UPDATE SET
                 install_id = EXCLUDED.install_id,
                 product_id = CASE WHEN existing.last_verified_at <= EXCLUDED.last_verified_at
                                   THEN EXCLUDED.product_id ELSE existing.product_id END,
                 expires_at = CASE WHEN existing.last_verified_at <= EXCLUDED.last_verified_at
                                   THEN EXCLUDED.expires_at ELSE existing.expires_at END,
                 will_renew = CASE WHEN existing.last_verified_at <= EXCLUDED.last_verified_at
                                   THEN EXCLUDED.will_renew ELSE existing.will_renew END,
                 acknowledged = existing.acknowledged OR EXCLUDED.acknowledged,
                 last_verified_at = GREATEST(existing.last_verified_at, EXCLUDED.last_verified_at),
                 updated_at = now()",
        )
        .bind(token)
        .bind(&subscription.product_id)
        .bind(install_id)
        .bind(subscription.expires_at)
        .bind(subscription.will_renew)
        .bind(subscription.acknowledged)
        .bind(checked_at)
        .bind(event_key("verify-linked", token))
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
        if let Some(old_token) = linked_token {
            // The verify event persists the link even if we have never seen the predecessor.
            let link_key = event_key("verify-linked", &old_token);
            sqlx::query(
                "INSERT INTO billing_events (event_key, kind, purchase_token)
                 VALUES ($1, 'verify-linked', $2) ON CONFLICT (event_key) DO NOTHING",
            )
            .bind(&link_key)
            .bind(token)
            .execute(&mut *tx)
            .await
            .map_err(database_error)?;
            sqlx::query(
                "UPDATE play_subscriptions
                 SET superseded_by = (SELECT purchase_token FROM billing_events WHERE event_key = $1),
                     updated_at = now()
                 WHERE token = $2 AND superseded_by IS NULL",
            )
            .bind(link_key)
            .bind(old_token)
            .execute(&mut *tx)
            .await
            .map_err(database_error)?;
        }
        let install_reported_other_token = install_reported_other(&mut tx, install_id, token)
            .await
            .map_err(database_error)?;
        let reported = sqlx::query(
            "INSERT INTO billing_events (event_key, kind, purchase_token, install_id)
             SELECT $1, 'verify', token, install_id
             FROM play_subscriptions
             WHERE token = $2 AND install_id = $3 AND superseded_by IS NULL AND expires_at > now()
             ON CONFLICT (event_key) DO NOTHING",
        )
        .bind(event_key("verify", token))
        .bind(token)
        .bind(install_id)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
        let current = installs::current_subscription(&mut *tx, install_id)
            .await
            .map_err(database_error)?;
        tx.commit().await.map_err(database_error)?;
        return Ok(Json(VerifyResponse {
            vip: vip_from_subscription(current),
            first_purchase: reported.rows_affected() == 1 && !install_reported_other_token,
        }));
    }

    let current = installs::current_subscription(&pool, install_id)
        .await
        .map_err(database_error)?;
    Ok(Json(VerifyResponse {
        vip: vip_from_subscription(current),
        first_purchase: false,
    }))
}

/// What one `/v1/me` re-query learned. Only `Refreshed` changes the stored subscription.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum RequeryOutcome {
    Refreshed,
    /// Play no longer knows the token (400/404/410). The row is left as it is.
    ConfirmedGone,
    /// Play errored, answered without a usable subscription, or the response did not parse.
    Failed,
}

/// Re-reads one subscription from Play. Failures start the per-token backoff in `PlayClient`;
/// DB errors propagate and the caller answers 503.
pub(crate) async fn refresh_subscription(
    pool: &PgPool,
    play: &PlayClient,
    current: &CurrentSubscription,
) -> Result<RequeryOutcome, AppError> {
    let purchase = match play.purchase(&current.token).await {
        Ok(purchase) => purchase,
        Err(PlayError::InvalidPurchase) => {
            confirm_expired(pool, current).await?;
            return Ok(RequeryOutcome::ConfirmedGone);
        }
        Err(PlayError::Unavailable) => return Ok(fail_requery(play, current)),
    };
    let Ok(Some(subscription)) = purchase.subscription() else {
        return Ok(fail_requery(play, current));
    };
    // Taken after Play answered: `subscription()` stamps `expires_at = min(expiry, now)` for lapsed
    // states, so an earlier timestamp would leave the row "expired but unconfirmed" forever.
    let checked_at = OffsetDateTime::now_utc();
    sqlx::query(
        "UPDATE play_subscriptions SET product_id = $1, expires_at = $2, will_renew = $3,
             acknowledged = acknowledged OR $4, last_verified_at = $5, updated_at = now()
         WHERE token = $6 AND last_verified_at = $7 AND superseded_by IS NULL",
    )
    .bind(subscription.product_id)
    .bind(subscription.expires_at)
    .bind(subscription.will_renew)
    .bind(subscription.acknowledged)
    .bind(checked_at)
    .bind(&current.token)
    .bind(current.last_verified_at)
    .execute(pool)
    .await
    .map_err(database_error)?;
    Ok(RequeryOutcome::Refreshed)
}

fn fail_requery(play: &PlayClient, current: &CurrentSubscription) -> RequeryOutcome {
    play.note_requery_failure(&current.token, Instant::now());
    RequeryOutcome::Failed
}

/// Records that Play was asked after expiry and still does not know the token. Only the check
/// time moves, so the row is not asked again until the TTL passes.
async fn confirm_expired(pool: &PgPool, current: &CurrentSubscription) -> Result<(), AppError> {
    sqlx::query(
        "UPDATE play_subscriptions SET last_verified_at = $1, updated_at = now()
         WHERE token = $2 AND last_verified_at = $3 AND superseded_by IS NULL",
    )
    .bind(OffsetDateTime::now_utc())
    .bind(&current.token)
    .bind(current.last_verified_at)
    .execute(pool)
    .await
    .map_err(database_error)?;
    Ok(())
}

/// Advisory-lock key for one install. Two tokens of the same install take this lock so their
/// "first purchase" checks cannot both see an empty history.
pub(super) fn install_lock_key(install_id: Uuid) -> String {
    format!("install:{install_id}")
}

/// Holds the install lock until the transaction ends.
async fn lock_install(conn: &mut PgConnection, install_id: Uuid) -> Result<(), sqlx::Error> {
    sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))")
        .bind(install_lock_key(install_id))
        .execute(conn)
        .await?;
    Ok(())
}

/// True when this install already has a `verify` event for a different token. The install lock
/// must be held, otherwise a concurrent verify can commit its event after this check.
async fn install_reported_other(
    conn: &mut PgConnection,
    install_id: Uuid,
    token: &str,
) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar(
        "SELECT EXISTS (
             SELECT 1 FROM billing_events
             WHERE kind = 'verify' AND install_id = $1 AND purchase_token IS DISTINCT FROM $2
         )",
    )
    .bind(install_id)
    .bind(token)
    .fetch_one(conn)
    .await
}

fn event_key(kind: &str, token: &str) -> String {
    format!(
        "{kind}:{}",
        URL_SAFE_NO_PAD.encode(Sha256::digest(token.as_bytes()))
    )
}

fn play_error(error: PlayError) -> AppError {
    match error {
        PlayError::InvalidPurchase => {
            AppError::new(ErrorCode::PurchaseInvalid, "invalid Play purchase token")
        }
        PlayError::Unavailable => {
            AppError::new(ErrorCode::UpstreamUnavailable, "Play billing unavailable")
        }
    }
}
