//! Persistence for install identities and their billing references (R-06, R-11).

use hmac::{Hmac, KeyInit, Mac};
use sha2::Sha256;
use sqlx::{Executor, Postgres};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::config::BillingRefSecret;

type HmacSha256 = Hmac<Sha256>;

/// Current subscription of one install: its newest non-superseded Play row.
#[derive(Clone, PartialEq, Eq)]
pub struct CurrentSubscription {
    pub product_id: String,
    pub(crate) token: String,
    pub(crate) last_verified_at: OffsetDateTime,
    pub expires_at_unix: i64,
    pub will_renew: Option<bool>,
    /// `expires_at > now()`, computed by the database clock.
    pub active: bool,
}

/// `billingRef = hex(HMAC-SHA256(BILLING_REF_SECRET, install_id))`. Stable for one install and
/// secret. The canonical hyphenated UUID text is hashed so every spelling of one UUID maps to
/// the same reference.
pub fn billing_ref(secret: &BillingRefSecret, install_id: Uuid) -> String {
    let mut mac = HmacSha256::new_from_slice(secret.expose().as_bytes())
        .expect("HMAC accepts keys of any length");
    mac.update(install_id.hyphenated().to_string().as_bytes());
    mac.finalize()
        .into_bytes()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Records the install on first sight. Idempotent: an existing row is left unchanged.
pub async fn upsert_install<'executor>(
    executor: impl Executor<'executor, Database = Postgres>,
    install_id: Uuid,
    billing_ref: &str,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO installs (install_id, billing_ref) VALUES ($1, $2)
         ON CONFLICT (install_id) DO NOTHING",
    )
    .bind(install_id)
    .bind(billing_ref)
    .execute(executor)
    .await?;
    Ok(())
}

/// Newest subscription by `expires_at` whose token has not been replaced by a newer Play token
/// (`superseded_by`, linkedPurchaseToken chain). OQ#8 transfers move `install_id` instead.
pub async fn current_subscription<'executor>(
    executor: impl Executor<'executor, Database = Postgres>,
    install_id: Uuid,
) -> Result<Option<CurrentSubscription>, sqlx::Error> {
    let subscription = sqlx::query_as::<_, (String, i64, Option<bool>, bool, String, OffsetDateTime)>(
        "SELECT product_id, EXTRACT(EPOCH FROM expires_at)::bigint, will_renew, expires_at > now(), token, last_verified_at
         FROM play_subscriptions
         WHERE install_id = $1 AND superseded_by IS NULL
         ORDER BY expires_at DESC
         LIMIT 1",
    )
    .bind(install_id)
    .fetch_optional(executor)
    .await?;
    Ok(subscription.map(
        |(product_id, expires_at_unix, will_renew, active, token, last_verified_at)| {
            CurrentSubscription {
                token,
                last_verified_at,
                product_id,
                expires_at_unix,
                will_renew,
                active,
            }
        },
    ))
}
