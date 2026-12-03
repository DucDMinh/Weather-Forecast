//! Notification scheduler (L13). Every minute it sends daily summaries; every 15th minute it also
//! runs the rain and severe-alert checks. Each pass: load registrations → fetch weather once per
//! 2-decimal coordinate cell → `select_notifications` (pure) → FCM → persist dedupe state.
//!
//! Starts only when `DATABASE_URL` and FCM are both configured. Failures are logged and the next
//! tick retries; a bad row or a failed send never aborts the whole pass.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::Arc;
use std::time::Duration;

use jiff::{Timestamp, civil::Date};
use sqlx::postgres::PgRow;
use sqlx::{PgPool, Row};
use tokio::time::{MissedTickBehavior, interval};

use crate::config::Config;
use crate::db;
use crate::notify::fcm::{FcmSender, SendOutcome};
use crate::notify::select::{
    CoordKey, DeviceStateUpdate, KIND_SUMMARY, NotificationContent, NotificationDecision,
    PushRegistration, RainBasis, SelectionOutcome, group_by_coord, select_notifications,
    summary_due_today,
};
use crate::weather::cache::CacheKey;
use crate::weather::model::WeatherResponse;
use crate::weather::provider::{WeatherProvider, owm_provider};
use crate::weather::routes::{SharedWeatherCache, UPSTREAM_TIMEOUT, app_lang, fetch_fresh};

/// One pass per minute: daily summaries are time-of-day sensitive.
pub const TICK_INTERVAL: Duration = Duration::from_secs(60);
/// Rain and severe checks run on every Nth tick (15 minutes, per the L13 plan).
pub const FULL_CHECK_EVERY_TICKS: u64 = 15;
/// Cap on FCM registrations deleted in one pass (L13-d). A burst beyond this suggests a broken FCM
/// project or credentials rather than real uninstalls, so the rest waits for a later pass.
pub const MAX_TOKEN_DELETES_PER_RUN: usize = 100;
/// Newest alert keys kept per device (L13-e). Older keys belong to alerts that already ended.
pub const MAX_SENT_ALERT_KEYS: i64 = 50;

/// Everything one pass needs. Tests build it directly with a mock provider and FCM base URL.
/// `cache` is the same instance `/v1/weather` uses (R-03, R-09), so both share one fetch per cell.
pub struct NotifyJob {
    pub pool: PgPool,
    pub provider: Arc<dyn WeatherProvider>,
    pub cache: SharedWeatherCache,
    pub fcm: FcmSender,
}

/// Counts from one pass, logged by the loop and asserted by tests.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct RunReport {
    pub sent: usize,
    pub failed: usize,
    pub tokens_deleted: u64,
}

/// Starts the background loop when `DATABASE_URL` and FCM are configured. Missing config logs
/// once and returns: the API keeps serving without push.
pub async fn spawn_if_configured(config: &Config, cache: SharedWeatherCache) {
    let Some(url) = config.database_url.as_ref() else {
        tracing::info!("notify cron disabled: DATABASE_URL is not set");
        return;
    };
    let fcm = match FcmSender::from_config(config).await {
        Ok(fcm) => fcm,
        Err(err) => {
            tracing::warn!(error = %err, "notify cron disabled");
            return;
        }
    };
    let Ok(pool) = db::connect(url).await else {
        tracing::warn!("notify cron disabled: could not connect to Postgres");
        return;
    };
    let Ok(provider) = owm_provider(config.owm_api_key.clone()) else {
        tracing::warn!("notify cron disabled: could not build the weather provider");
        return;
    };
    let job = NotifyJob {
        pool,
        provider,
        cache,
        fcm,
    };
    tokio::spawn(run_forever(job));
}

async fn run_forever(job: NotifyJob) {
    let mut ticker = interval(TICK_INTERVAL);
    ticker.set_missed_tick_behavior(MissedTickBehavior::Skip);
    let mut tick_count: u64 = 0;
    loop {
        ticker.tick().await;
        tick_count += 1;
        let full_pass = tick_count.is_multiple_of(FULL_CHECK_EVERY_TICKS);
        match run_once(&job, Timestamp::now(), full_pass).await {
            Ok(report) => tracing::info!(
                sent = report.sent,
                failed = report.failed,
                tokens_deleted = report.tokens_deleted,
                full_pass,
                "notify cron pass finished"
            ),
            Err(err) => tracing::warn!(error = %err, "notify cron pass failed"),
        }
    }
}

/// One pass at `now`. `full_pass` = rain and severe checks too; otherwise daily summaries only.
pub async fn run_once(
    job: &NotifyJob,
    now: Timestamp,
    full_pass: bool,
) -> Result<RunReport, sqlx::Error> {
    let registrations = scope_registrations(load_registrations(&job.pool).await?, full_pass, now);
    let mut outcome = SelectionOutcome::default();
    for (lang, devices) in split_by_lang(registrations) {
        let weather = fetch_weather_by_coord(job, &devices, &lang).await;
        let selected = select_notifications(&devices, &weather, now);
        outcome.decisions.extend(selected.decisions);
        outcome.updates.extend(selected.updates);
    }
    let mut report = RunReport::default();
    let (dead_tokens, delivered) = send_all(&job.fcm, &outcome.decisions, &mut report).await;
    let confirmed = confirmed_updates(&outcome.updates, &delivered);
    persist_updates(&job.pool, &confirmed).await?;
    report.tokens_deleted =
        delete_invalid_tokens(&job.pool, capped_delete_batch(dead_tokens)).await?;
    Ok(report)
}

/// Full passes check every device. A minute pass keeps only devices whose daily summary is due now,
/// and only their summary kind: a cell with nothing due costs no provider call (R-03 quota).
fn scope_registrations(
    registrations: Vec<PushRegistration>,
    full_pass: bool,
    now: Timestamp,
) -> Vec<PushRegistration> {
    if full_pass {
        return registrations;
    }
    registrations
        .into_iter()
        .filter(|registration| summary_due_today(registration, now).is_some())
        .map(|mut registration| {
            registration.kinds.retain(|kind| kind == KIND_SUMMARY);
            registration
        })
        .collect()
}

/// Groups by the registration's language: weather is fetched in that language so the cache key
/// matches what `/v1/weather` stores for the same app language (R-03).
fn split_by_lang(registrations: Vec<PushRegistration>) -> BTreeMap<String, Vec<PushRegistration>> {
    let mut by_lang: BTreeMap<String, Vec<PushRegistration>> = BTreeMap::new();
    for registration in registrations {
        let lang = registration.lang.clone();
        by_lang.entry(lang).or_default().push(registration);
    }
    by_lang
}

/// Fetches once per coordinate cell through the shared cache. A failed cell is logged and skipped,
/// so its devices get nothing this pass but the other cells still send.
async fn fetch_weather_by_coord(
    job: &NotifyJob,
    registrations: &[PushRegistration],
    lang: &str,
) -> HashMap<CoordKey, WeatherResponse> {
    let mut weather_by_coord = HashMap::new();
    for (coord, devices) in group_by_coord(registrations) {
        let Some(first) = devices.first() else {
            continue;
        };
        let key = CacheKey::new(first.latitude, first.longitude, app_lang(Some(lang)));
        let fetched = job
            .cache
            .get_or_fetch(key.clone(), || {
                fetch_fresh(job.provider.as_ref(), UPSTREAM_TIMEOUT, &key)
            })
            .await;
        match fetched {
            Ok(cached) => {
                weather_by_coord.insert(coord, cached.value);
            }
            Err(err) => tracing::warn!(error = %err, "weather fetch failed for a notify cell"),
        }
    }
    weather_by_coord
}

/// A (device, kind) pair FCM accepted. Only these may be recorded as sent (F1).
type Delivered = HashSet<(String, Delivery)>;

#[derive(Debug, PartialEq, Eq, Hash)]
enum Delivery {
    Summary,
    Rain,
    Severe(String),
}

fn delivery_of(content: &NotificationContent) -> Delivery {
    match content {
        NotificationContent::Summary { .. } => Delivery::Summary,
        NotificationContent::Rain { .. } => Delivery::Rain,
        NotificationContent::Severe { alert_key, .. } => Delivery::Severe(alert_key.clone()),
    }
}

/// Sends every decision. A failed send is logged (without token or install id) and skipped.
/// Returns the tokens FCM reported as no longer registered, and the sends FCM accepted.
async fn send_all(
    fcm: &FcmSender,
    decisions: &[NotificationDecision],
    report: &mut RunReport,
) -> (Vec<String>, Delivered) {
    let mut dead_tokens = Vec::new();
    let mut delivered = Delivered::new();
    for decision in decisions {
        let (title, body) = render(&decision.content);
        match fcm.send(&decision.token, &title, &body).await {
            Ok(SendOutcome::Sent) => {
                report.sent += 1;
                let kind = delivery_of(&decision.content);
                delivered.insert((decision.install_id.clone(), kind));
            }
            Ok(SendOutcome::InvalidToken) => dead_tokens.push(decision.token.clone()),
            Err(err) => {
                report.failed += 1;
                tracing::warn!(error = %err, "push send failed");
            }
        }
    }
    (dead_tokens, delivered)
}

/// Keeps only the dedupe fields whose send FCM accepted (F1). A failed send leaves its field
/// unset, so the next pass sends it again instead of recording an alert the device never got.
fn confirmed_updates(
    updates: &[DeviceStateUpdate],
    delivered: &Delivered,
) -> Vec<DeviceStateUpdate> {
    updates
        .iter()
        .filter_map(|update| {
            let sent = |kind: Delivery| delivered.contains(&(update.install_id.clone(), kind));
            let confirmed = DeviceStateUpdate {
                install_id: update.install_id.clone(),
                last_summary_date: update.last_summary_date.filter(|_| sent(Delivery::Summary)),
                last_rain_alert_at: update.last_rain_alert_at.filter(|_| sent(Delivery::Rain)),
                new_alert_keys: update
                    .new_alert_keys
                    .iter()
                    .filter(|key| sent(Delivery::Severe(key.to_string())))
                    .cloned()
                    .collect(),
            };
            let changed = confirmed.last_summary_date.is_some()
                || confirmed.last_rain_alert_at.is_some()
                || !confirmed.new_alert_keys.is_empty();
            changed.then_some(confirmed)
        })
        .collect()
}

/// Notification copy. English only for now: localized FCM text is not part of L13 (residual risk).
pub fn render(content: &NotificationContent) -> (String, String) {
    match content {
        NotificationContent::Summary {
            high_c,
            low_c,
            rain_chance_pct,
            ..
        } => {
            let rain = rain_chance_pct
                .map(|pct| format!(", rain chance {pct}%"))
                .unwrap_or_default();
            (
                "Today's weather".to_owned(),
                format!("High {high_c:.0}°C, low {low_c:.0}°C{rain}"),
            )
        }
        NotificationContent::Rain { basis } => ("Rain expected soon".to_owned(), rain_body(basis)),
        NotificationContent::Severe {
            event, sender_name, ..
        } => (
            "Weather alert".to_owned(),
            match sender_name {
                Some(sender) => format!("{event} from {sender}"),
                None => event.clone(),
            },
        ),
    }
}

fn rain_body(basis: &RainBasis) -> String {
    match basis {
        RainBasis::Minutely { total_mm } => {
            format!("About {total_mm:.1} mm of rain in the next hour")
        }
        RainBasis::Hourly { max_pop } => {
            format!(
                "Rain chance up to {:.0}% in the next 2 hours",
                max_pop * 100.0
            )
        }
    }
}

/// Caps one pass's deletions (L13-d). Tokens beyond the cap stay registered until a later pass.
fn capped_delete_batch(mut dead_tokens: Vec<String>) -> Vec<String> {
    if dead_tokens.len() > MAX_TOKEN_DELETES_PER_RUN {
        tracing::warn!(
            found = dead_tokens.len(),
            limit = MAX_TOKEN_DELETES_PER_RUN,
            "too many unregistered FCM tokens in one pass; deleting only the first batch"
        );
    }
    dead_tokens.truncate(MAX_TOKEN_DELETES_PER_RUN);
    dead_tokens
}

const LOAD_REGISTRATIONS_SQL: &str =
    "SELECT install_id::text AS install_id, fcm_token, lat, lon, tz, lang, kinds,
        summary_time, to_char(last_summary_date, 'YYYY-MM-DD') AS last_summary_date,
        EXTRACT(EPOCH FROM last_rain_alert_at)::bigint AS last_rain_alert_at, sent_alert_ids
    FROM push_subscriptions";

/// Reads every registration. A row that cannot be decoded is logged and skipped, not fatal.
async fn load_registrations(pool: &PgPool) -> Result<Vec<PushRegistration>, sqlx::Error> {
    let rows = sqlx::query(LOAD_REGISTRATIONS_SQL).fetch_all(pool).await?;
    let mut registrations = Vec::with_capacity(rows.len());
    for row in &rows {
        match registration_from_row(row) {
            Ok(registration) => registrations.push(registration),
            Err(err) => tracing::warn!(error = %err, "skipping unreadable push registration"),
        }
    }
    Ok(registrations)
}

fn registration_from_row(row: &PgRow) -> Result<PushRegistration, sqlx::Error> {
    let last_summary_date: Option<String> = row.try_get("last_summary_date")?;
    let sent_alert_keys: Vec<String> = row.try_get("sent_alert_ids")?;
    Ok(PushRegistration {
        install_id: row.try_get("install_id")?,
        token: row.try_get("fcm_token")?,
        latitude: row.try_get("lat")?,
        longitude: row.try_get("lon")?,
        time_zone: row.try_get("tz")?,
        lang: row.try_get("lang")?,
        kinds: row.try_get("kinds")?,
        summary_time: row.try_get("summary_time")?,
        last_summary_date: last_summary_date.and_then(|raw| raw.parse::<Date>().ok()),
        last_rain_alert_at: row.try_get("last_rain_alert_at")?,
        sent_alert_keys: sent_alert_keys.into_iter().collect(),
    })
}

/// Writes the dedupe state the selector decided on. `COALESCE` keeps a field unchanged when the
/// decision did not touch it. Alert keys keep only the newest `MAX_SENT_ALERT_KEYS` (L13-e).
/// The outer `ORDER BY` restores oldest-first order: the array must stay in time order, or the next
/// write would cut the newest key instead of the oldest one.
const PERSIST_STATE_SQL: &str = "UPDATE push_subscriptions SET
        last_summary_date = COALESCE($2::date, last_summary_date),
        last_rain_alert_at = COALESCE(to_timestamp($3::double precision), last_rain_alert_at),
        sent_alert_ids = ARRAY(
            SELECT recent.key FROM (
                SELECT keys.key, keys.position
                FROM unnest(sent_alert_ids || $4::text[]) WITH ORDINALITY AS keys(key, position)
                ORDER BY keys.position DESC
                LIMIT $5
            ) AS recent
            ORDER BY recent.position
        )
    WHERE install_id = $1::uuid";

pub async fn persist_updates(
    pool: &PgPool,
    updates: &[DeviceStateUpdate],
) -> Result<(), sqlx::Error> {
    for update in updates {
        sqlx::query(PERSIST_STATE_SQL)
            .bind(&update.install_id)
            .bind(update.last_summary_date.map(|date| date.to_string()))
            .bind(update.last_rain_alert_at.map(|secs| secs as f64))
            .bind(&update.new_alert_keys)
            .bind(MAX_SENT_ALERT_KEYS)
            .execute(pool)
            .await?;
    }
    Ok(())
}

/// Removes registrations whose FCM token is dead. Deletes by token, which is unique per row.
async fn delete_invalid_tokens(pool: &PgPool, tokens: Vec<String>) -> Result<u64, sqlx::Error> {
    if tokens.is_empty() {
        return Ok(0);
    }
    let result = sqlx::query("DELETE FROM push_subscriptions WHERE fcm_token = ANY($1::text[])")
        .bind(&tokens)
        .execute(pool)
        .await?;
    Ok(result.rows_affected())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn summary_text_includes_rain_chance_only_when_known() {
        let with_rain = NotificationContent::Summary {
            high_c: 31.4,
            low_c: 24.0,
            rain_chance_pct: Some(60),
            condition_main: None,
        };
        assert_eq!(render(&with_rain).1, "High 31°C, low 24°C, rain chance 60%");
        let without_rain = NotificationContent::Summary {
            high_c: 31.4,
            low_c: 24.0,
            rain_chance_pct: None,
            condition_main: None,
        };
        assert_eq!(render(&without_rain).1, "High 31°C, low 24°C");
    }

    #[test]
    fn severe_text_names_sender_when_present() {
        let content = NotificationContent::Severe {
            event: "Flood".into(),
            sender_name: Some("NCHMF".into()),
            alert_key: "Flood|1|2".into(),
        };
        assert_eq!(
            render(&content),
            ("Weather alert".into(), "Flood from NCHMF".into())
        );
    }

    /// Ho Chi Minh device with summary 07:00 and all three kinds; `now` decides whether it is due.
    fn hcm_device(last_summary_date: Option<&str>) -> PushRegistration {
        PushRegistration {
            install_id: "d".into(),
            token: "t".into(),
            latitude: 10.78,
            longitude: 106.70,
            time_zone: "Asia/Ho_Chi_Minh".into(),
            lang: "en".into(),
            kinds: vec!["summary".into(), "rain".into(), "severe".into()],
            summary_time: "07:00".into(),
            last_summary_date: last_summary_date.map(|raw| raw.parse().unwrap()),
            last_rain_alert_at: None,
            sent_alert_keys: Default::default(),
        }
    }

    #[test]
    fn minute_pass_keeps_only_devices_whose_summary_is_due() {
        // 00:10Z = 07:10 HCM: inside the summary window.
        let due_now = at("2026-12-03T00:10:00Z");
        let minute = scope_registrations(vec![hcm_device(None)], false, due_now);
        assert_eq!(minute.len(), 1);
        assert_eq!(minute[0].kinds, vec!["summary".to_owned()]);
        // Already sent today, or outside the window: no device, so no provider call for its cell.
        let sent_today = scope_registrations(vec![hcm_device(Some("2026-12-03"))], false, due_now);
        assert!(sent_today.is_empty());
        let outside_window =
            scope_registrations(vec![hcm_device(None)], false, at("2026-12-03T05:00:00Z"));
        assert!(outside_window.is_empty());
    }

    #[test]
    fn full_pass_keeps_every_device_and_kind() {
        let full = scope_registrations(
            vec![hcm_device(Some("2026-12-03"))],
            true,
            at("2026-12-03T05:00:00Z"),
        );
        assert_eq!(full.len(), 1);
        assert_eq!(full[0].kinds.len(), 3);
    }

    #[test]
    fn failed_sends_are_not_recorded_as_sent() {
        let date: Date = "2026-12-03".parse().unwrap();
        let update = DeviceStateUpdate {
            install_id: "d".into(),
            last_summary_date: Some(date),
            last_rain_alert_at: Some(1_000),
            new_alert_keys: vec!["Flood|1|2".into(), "Wind|1|2".into()],
        };
        // Summary and the Flood alert were accepted; rain and the Wind alert failed.
        let delivered: Delivered = HashSet::from([
            ("d".to_owned(), Delivery::Summary),
            ("d".to_owned(), Delivery::Severe("Flood|1|2".into())),
        ]);
        let kept = confirmed_updates(std::slice::from_ref(&update), &delivered);
        assert_eq!(
            kept,
            vec![DeviceStateUpdate {
                install_id: "d".into(),
                last_summary_date: Some(date),
                last_rain_alert_at: None,
                new_alert_keys: vec!["Flood|1|2".into()],
            }]
        );
        // Nothing accepted: the device is not touched at all, so the next pass retries it.
        assert!(confirmed_updates(&[update], &Delivered::new()).is_empty());
    }

    fn at(rfc3339: &str) -> Timestamp {
        rfc3339.parse().expect("valid timestamp")
    }

    #[test]
    fn token_deletions_are_capped_per_pass() {
        let dead: Vec<String> = (0..MAX_TOKEN_DELETES_PER_RUN + 5)
            .map(|index| format!("token-{index}"))
            .collect();
        let batch = capped_delete_batch(dead);
        assert_eq!(batch.len(), MAX_TOKEN_DELETES_PER_RUN);
        assert_eq!(batch[0], "token-0");
    }
}
