//! Push registration routes `PUT /v1/push` and `DELETE /v1/push` (R-08, R-11).
//!
//! Both answer 200 with a JSON body. The app's `apiRequest` rejects an empty 2xx body, so 204 is not used.

use axum::extract::Extension;
use axum::extract::rejection::JsonRejection;
use axum::http::HeaderMap;
use axum::routing::put;
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use crate::config::BillingRefSecret;
use crate::error::{AppError, ErrorCode};
use crate::installs::{self, billing_ref};
use crate::me::{database_error, parse_install_id};

const FCM_TOKEN_MAX_LEN: usize = 4096;
const TIME_ZONE_MAX_LEN: usize = 64;
/// Same language codes as `weather::routes`; the app only sends these after resolving `auto`.
const LANG_CODES: [&str; 9] = ["en", "vi", "id", "hi", "zh", "ru", "ja", "pt", "es"];
/// Notification kinds the app may enable (same strings as NOTIFICATION_KINDS in apps/mobile). Unknown values are rejected, not stored.
const KIND_WHITELIST: [&str; 3] = ["summary", "rain", "severe"];

pub(super) fn router() -> Router {
    Router::new().route("/push", put(put_push).delete(delete_push))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PushRequest {
    fcm_token: String,
    lat: f64,
    lon: f64,
    tz: String,
    lang: String,
    kinds: Vec<String>,
    summary_time: String,
}

/// A validated registration ready to store. Coordinates are already rounded to 2 decimals.
/// No `Debug` derive: it holds the FCM token, which must not reach logs.
struct PushRegistration {
    fcm_token: String,
    lat: f64,
    lon: f64,
    tz: String,
    lang: String,
    kinds: Vec<String>,
    summary_time: String,
}

impl PushRegistration {
    fn from_request(request: PushRequest) -> Result<Self, AppError> {
        Ok(Self {
            fcm_token: validate_fcm_token(request.fcm_token)?,
            lat: validate_coordinate(request.lat, 90.0, "lat must be a number between -90 and 90")?,
            lon: validate_coordinate(
                request.lon,
                180.0,
                "lon must be a number between -180 and 180",
            )?,
            tz: validate_time_zone(request.tz)?,
            lang: validate_lang(request.lang)?,
            kinds: validate_kinds(request.kinds)?,
            summary_time: validate_summary_time(request.summary_time)?,
        })
    }
}

/// `PUT /v1/push`: upserts this install's registration (one row per install).
async fn put_push(
    headers: HeaderMap,
    pool: Option<Extension<PgPool>>,
    secret: Option<Extension<BillingRefSecret>>,
    body: Result<Json<PushRequest>, JsonRejection>,
) -> Result<Json<Value>, AppError> {
    let install_id = parse_install_id(&headers)?;
    let Json(request) = body.map_err(|_| invalid("expected a JSON push registration"))?;
    let registration = PushRegistration::from_request(request)?;
    let (Some(Extension(pool)), Some(Extension(secret))) = (pool, secret) else {
        return Err(database_unavailable());
    };
    save_registration(&pool, &secret, install_id, &registration).await?;
    Ok(Json(json!({ "ok": true })))
}

/// `DELETE /v1/push`: removes this install's row. Idempotent: no row is still a 200.
async fn delete_push(
    headers: HeaderMap,
    pool: Option<Extension<PgPool>>,
) -> Result<Json<Value>, AppError> {
    let install_id = parse_install_id(&headers)?;
    let Some(Extension(pool)) = pool else {
        return Err(database_unavailable());
    };
    sqlx::query("DELETE FROM push_subscriptions WHERE install_id = $1")
        .bind(install_id)
        .execute(&pool)
        .await
        .map_err(database_error)?;
    Ok(Json(json!({ "ok": true })))
}

/// One transaction: the install row must exist for the foreign key, and a token moves to this
/// install by deleting the other install's row first.
async fn save_registration(
    pool: &PgPool,
    secret: &BillingRefSecret,
    install_id: Uuid,
    registration: &PushRegistration,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await.map_err(database_error)?;
    installs::upsert_install(&mut *tx, install_id, &billing_ref(secret, install_id))
        .await
        .map_err(database_error)?;
    sqlx::query("DELETE FROM push_subscriptions WHERE fcm_token = $1 AND install_id <> $2")
        .bind(&registration.fcm_token)
        .bind(install_id)
        .execute(&mut *tx)
        .await
        .map_err(database_error)?;
    sqlx::query(
        "INSERT INTO push_subscriptions (install_id, fcm_token, lat, lon, tz, lang, kinds, summary_time)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (install_id) DO UPDATE SET
            fcm_token = EXCLUDED.fcm_token,
            lat = EXCLUDED.lat,
            lon = EXCLUDED.lon,
            tz = EXCLUDED.tz,
            lang = EXCLUDED.lang,
            kinds = EXCLUDED.kinds,
            summary_time = EXCLUDED.summary_time,
            updated_at = now()",
    )
    .bind(install_id)
    .bind(&registration.fcm_token)
    .bind(registration.lat)
    .bind(registration.lon)
    .bind(&registration.tz)
    .bind(&registration.lang)
    .bind(&registration.kinds)
    .bind(&registration.summary_time)
    .execute(&mut *tx)
    .await
    .map_err(database_error)?;
    tx.commit().await.map_err(database_error)
}

/// Validation messages never echo the value, so the FCM token cannot leak through an error body.
fn invalid(message: &'static str) -> AppError {
    AppError::new(ErrorCode::InvalidParams, message)
}

fn database_unavailable() -> AppError {
    AppError::new(
        ErrorCode::UpstreamUnavailable,
        "push database is not configured",
    )
}

fn validate_fcm_token(token: String) -> Result<String, AppError> {
    if token.trim().is_empty() || token.trim() != token || token.len() > FCM_TOKEN_MAX_LEN {
        return Err(invalid(
            "fcmToken must be a non-empty token without surrounding spaces",
        ));
    }
    Ok(token)
}

/// Range-checks first, then rounds. Rounding after the check cannot push a value out of range.
fn validate_coordinate(value: f64, limit: f64, message: &'static str) -> Result<f64, AppError> {
    if !value.is_finite() || value.abs() > limit {
        return Err(invalid(message));
    }
    Ok(round_to_centi(value))
}

/// Same 2-decimal rounding as the weather cache key, so stored coordinates match cache keys (R-03, R-09).
fn round_to_centi(value: f64) -> f64 {
    (value * 100.0).round() / 100.0
}

/// Format check only (IANA-style charset and length). There is no tz database in the dependencies,
/// so an unknown zone name passes here; the L13 cron must handle it without failing the whole batch.
fn validate_time_zone(tz: String) -> Result<String, AppError> {
    let well_formed = !tz.is_empty()
        && tz.len() <= TIME_ZONE_MAX_LEN
        && tz
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-' | b'+' | b'/'));
    if !well_formed {
        return Err(invalid("tz must be an IANA time zone name"));
    }
    Ok(tz)
}

fn validate_lang(lang: String) -> Result<String, AppError> {
    if !LANG_CODES.contains(&lang.as_str()) {
        return Err(invalid(
            "lang must be one of the supported app language codes",
        ));
    }
    Ok(lang)
}

/// Rejects unknown kinds and drops duplicates, keeping the first occurrence's order.
fn validate_kinds(kinds: Vec<String>) -> Result<Vec<String>, AppError> {
    let mut unique: Vec<String> = Vec::with_capacity(kinds.len());
    for kind in kinds {
        if !KIND_WHITELIST.contains(&kind.as_str()) {
            return Err(invalid("kinds contains an unsupported notification kind"));
        }
        if !unique.contains(&kind) {
            unique.push(kind);
        }
    }
    Ok(unique)
}

fn validate_summary_time(value: String) -> Result<String, AppError> {
    if !is_hh_mm(&value) {
        return Err(invalid("summaryTime must be HH:MM in 24-hour time"));
    }
    Ok(value)
}

fn is_hh_mm(value: &str) -> bool {
    let Some((hours, minutes)) = value.split_once(':') else {
        return false;
    };
    let is_two_digits =
        |part: &str| part.len() == 2 && part.bytes().all(|byte| byte.is_ascii_digit());
    is_two_digits(hours)
        && is_two_digits(minutes)
        && hours.parse::<u8>().is_ok_and(|hour| hour < 24)
        && minutes.parse::<u8>().is_ok_and(|minute| minute < 60)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn coordinates_round_to_two_decimals_and_reject_out_of_range() {
        assert_eq!(round_to_centi(21.028_5), 21.03);
        assert_eq!(round_to_centi(-105.854_2), -105.85);
        assert!(validate_coordinate(90.5, 90.0, "lat").is_err());
        assert!(validate_coordinate(f64::NAN, 90.0, "lat").is_err());
        assert_eq!(validate_coordinate(89.999, 90.0, "lat").unwrap(), 90.0);
    }

    #[test]
    fn kinds_are_whitelisted_and_deduplicated() {
        let kinds = validate_kinds(vec!["rain".into(), "summary".into(), "rain".into()]).unwrap();
        assert_eq!(kinds, ["rain", "summary"]);
        assert!(validate_kinds(vec!["spam".into()]).is_err());
        assert!(validate_kinds(Vec::new()).unwrap().is_empty());
    }

    #[test]
    fn summary_time_must_be_zero_padded_24_hour_clock() {
        for valid in ["00:00", "07:30", "23:59"] {
            assert!(is_hh_mm(valid), "{valid}");
        }
        for invalid_value in ["24:00", "7:30", "07:60", "07-30", "07:30:00", "", "ab:cd"] {
            assert!(!is_hh_mm(invalid_value), "{invalid_value}");
        }
    }

    #[test]
    fn fcm_token_rejects_blank_padded_and_oversized_values() {
        assert!(validate_fcm_token("abc:def".into()).is_ok());
        assert!(validate_fcm_token("  ".into()).is_err());
        assert!(validate_fcm_token(" abc".into()).is_err());
        assert!(validate_fcm_token("x".repeat(FCM_TOKEN_MAX_LEN + 1)).is_err());
    }

    #[test]
    fn time_zone_and_lang_are_format_checked() {
        assert!(validate_time_zone("Asia/Ho_Chi_Minh".into()).is_ok());
        assert!(validate_time_zone("Asia/Ho Chi Minh".into()).is_err());
        assert!(validate_time_zone(String::new()).is_err());
        assert!(validate_lang("vi".into()).is_ok());
        assert!(validate_lang("xx".into()).is_err());
    }
}
