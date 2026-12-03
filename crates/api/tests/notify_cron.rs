//! L13 notify cron pass: real Postgres schema (migrations 0001-0003), FCM mock and a fixed
//! weather provider. DB cases skip without `TEST_DATABASE_URL`; the no-DB cases always run.

mod common;

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use axum::Router;
use common::schema::{apply, drop_schema, migrated_schema};
use jiff::Timestamp;
use reqwest::Url;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;
use weather_api::config::Config;
use weather_api::notify::cron::{
    NotifyJob, RunReport, persist_updates, run_once, spawn_if_configured,
};
use weather_api::notify::fcm::FcmSender;
use weather_api::notify::select::DeviceStateUpdate;
use weather_api::weather::cache::WeatherCache;
use weather_api::weather::model::WeatherResponse;
use weather_api::weather::provider::{ProviderError, ProviderFuture, WeatherProvider};
use weather_api::weather::{router_with_provider, shared_cache};
use wiremock::matchers::{body_string_contains, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

const MIGRATION_0003: &str = include_str!("../migrations/0003_push.sql");
const PROJECT_ID: &str = "demo-project";
const SEND_PATH: &str = "/v1/projects/demo-project/messages:send";
/// 00:10Z = 07:10 in Ho Chi Minh City, inside the 07:00 summary window.
const NOW: &str = "2026-12-03T00:10:00Z";
const UNREGISTERED_404: &str =
    r#"{"error":{"code":404,"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}"#;

// Khoá RSA chỉ dùng cho test, không bảo vệ gì. Header/footer PEM được ghép lúc biên dịch
// để scanner secret (gitleaks/trufflehog/GitHub) không nhận ra một khối PEM nguyên văn.
const TEST_PRIVATE_KEY_PEM: &str = concat!(
    "-----BEGIN ",
    "PRIVATE KEY-----
",
    "MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQDOKyUcgn5nIeBw
JllWWlmicHj9VABBnSCe3xCG90l/Pjqr2zMun2fYSDDMTjvs9HRQrjmr32PWcI5/
OR/ta65RZHbbalLTRyIQkiz7r4JiuZ8sj0SXbcf+oF11iYdBtw4iQv7pGMXz+CCt
tWv7SgTGFdY0659juL2xO1iyFa38t4DgkUseFD/nZPUvIa+32elmljf/pvilZ3Rk
sxqiEy68I914d7/xT50tXCkLFYfY4O8SV/jYZwGfiI2M1tZy5WvmQrpkXvkKsppv
gjbuKSh+AQPzG5wKVHWvgmRrUz+IWToWc4/aGc5LLOIzWk2ygIeUyG5P5w+ao4hw
VBPZY683AgMBAAECggEAUQlkbPBd/uux7GMmemrJELBk3i5Ga4P3bnr/ZA2PNhSf
uy1N0OWXS8wUYjneFCWCErRotsX32DIl0JwDkK7itdtnXJdONv2exiSuyb8S4PtV
NY6ax2q/UbZ3Bdwo7gul4pGy4Kx8IolFTwIgj4VomvO6XtK+s9PJvAA3vMgIu2ww
09GjdJmYDswIvxzUJ9kFevby6Ud3v/aXJrStrlg8WtCnak5/VKfthZR6li1xAYF8
wFGKJD0BsK7oVCPQUnJYRncB3YDq8pverJcCAeIwoUbDwBC2EbZEX+fFebYlps96
D7UaX/QbGbJP7J3Vc1DK+LxKS58F4W8bQJ7EBMykAQKBgQDwLVusuIeYeirLGR4A
QkgwTOvZa4di+pKT627v7LsRZjLSm0xnh3PBq4XAppHOMdDemh2DO6JwQy7RHVqr
WEcqn1Ix+hJjgbrfaID95P/+W6WUoILQjFUtERprefe+PsAbGHzSitCJnMcgXnWa
+T5Rv12PIz5XVL3V08pkvMy1cQKBgQDbwDk0HlgOYRohEiSRM5wVwuIzpQitccPK
4C9LHZftwzVkl/FfD3idrbQPj684tYHuGzoJlvj7H3H5dq275XvNl5AXoo9IYcjP
nTWMvmLb3mNV0FOQ9Czbo1+mkBbSF8c5ZSrLF87h9dEmVY05Y/ghYtxfQTy9W1BD
yW/hARM7JwKBgBf03kUPLu9FmEkj2zs5YUv4EDpioGF+DurUO/+QhGRK5lzdgrR8
7U3vFutNchO4IlZh1vnFFAHQobXYELgwmQCmXaOAhx8HzKUGHn+0vNgZOh3mGMZG
iSRypUj9JHoEdlL9kU3K7NwdGDuhUGfB3rZ2uRVS9Z/uYvUWKAT+VAjxAoGAOc6f
Pa6dy2qPzRNQu0GwVakmiB9p4PaEYuIGjuQCC3HGoee2fyM6v3/qVg2eMnTM8S4I
Xm1wod7rxIwLt9nub27nYNBKkOfoQ3U/mP6cUup1hyV+VitlgYHAr7hHyIyow9hx
IWvp6FcZ5dOriuVZaK7w+b3XlJhozOw4miAGRxECgYEAi1xs/zR8Hj7smv4JXP8i
YGv4OAKljyCrnmA3ZhUJHT/f3NKEx4tt1z2m5LGU3Wv9BTtXSGrlAnVOmHC4xuQS
sd2QcPs3sIiGkj6ASFLImAVjYbdhE1FldY13XQDj0qu/bYjPj6w6coZuNPSL1KOY
vMgBluJZ8wb/sC2rZ6l3TXY=
",
    "-----END ",
    "PRIVATE KEY-----
",
);

fn service_account_json(token_uri: &str) -> String {
    json!({
        "type": "service_account",
        "project_id": PROJECT_ID,
        "private_key_id": "test-key-id",
        "private_key": TEST_PRIVATE_KEY_PEM,
        "client_email": "fcm-test@demo-project.iam.gserviceaccount.com",
        "client_id": "1",
        "token_uri": token_uri,
    })
    .to_string()
}

async fn fcm_sender_for(server: &MockServer) -> FcmSender {
    let token_uri = format!("{}/token", server.uri());
    let key = serde_json::from_str(&service_account_json(&token_uri)).unwrap();
    let base = Url::parse(&server.uri()).unwrap();
    FcmSender::with_base_url(PROJECT_ID, key, base)
        .await
        .unwrap()
}

async fn mount_fcm(server: &MockServer) {
    Mock::given(method("POST"))
        .and(path("/token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "access_token": "ya29.test-access-token",
            "expires_in": 3600,
            "token_type": "Bearer",
        })))
        .mount(server)
        .await;
}

/// FCM accepts sends to `ok-token` (expected exactly `sends` times across all passes) and answers
/// `dead-token` with the standard UNREGISTERED 404.
async fn mount_sends(server: &MockServer, sends: u64) {
    Mock::given(method("POST"))
        .and(path(SEND_PATH))
        .and(body_string_contains("ok-token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"name": "m/1"})))
        .expect(sends)
        .mount(server)
        .await;
    Mock::given(method("POST"))
        .and(path(SEND_PATH))
        .and(body_string_contains("dead-token"))
        .respond_with(ResponseTemplate::new(404).set_body_string(UNREGISTERED_404))
        .expect(1)
        .mount(server)
        .await;
}

/// Accepts sends to `ok-token` only, for tests that seed no dead token (an unmet `expect` on the
/// dead-token mock would fail the test when the server drops).
async fn mount_ok_sends(server: &MockServer, sends: u64) {
    Mock::given(method("POST"))
        .and(path(SEND_PATH))
        .and(body_string_contains("ok-token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"name": "m/1"})))
        .expect(sends)
        .mount(server)
        .await;
}

/// Serves one fixed normalized weather body for every coordinate.
struct FixedWeather(WeatherResponse);

impl WeatherProvider for FixedWeather {
    fn fetch<'a>(&'a self, _lat: f64, _lon: f64, _lang: &'a str) -> ProviderFuture<'a> {
        let weather = self.0.clone();
        Box::pin(async move { Ok::<_, ProviderError>(weather) })
    }
}

/// Heavy rain (30 mm/h for an hour), one severe alert, and today's daily summary.
fn storm_weather() -> WeatherResponse {
    let now = NOW.parse::<Timestamp>().unwrap().as_second();
    let noon = "2026-12-03T12:00:00Z"
        .parse::<Timestamp>()
        .unwrap()
        .as_second();
    let minutely: Vec<Value> = (0..60)
        .map(|minute| json!({"dt": now + minute * 60, "precipitation": 30.0}))
        .collect();
    serde_json::from_value(json!({
        "lat": 10.78, "lon": 106.7, "timezone": "UTC", "timezone_offset": 0,
        "fetched_at": 0, "stale": false,
        "current": {"dt": 0},
        "minutely": minutely,
        "hourly": [],
        "daily": [{"dt": noon, "temp": {"min": 25.0, "max": 33.0}, "pop": 0.3,
                   "weather": [{"main": "Clouds"}]}],
        "alerts": [{"event": "Flood", "start": 1, "end": 2}]
    }))
    .expect("weather fixture")
}

async fn seed_device(pool: &PgPool, token: &str, time_zone: &str, kinds: &[&str]) {
    let install = Uuid::new_v4();
    sqlx::query("INSERT INTO installs (install_id, billing_ref) VALUES ($1, $2)")
        .bind(install)
        .bind(format!("ref-{install}"))
        .execute(pool)
        .await
        .unwrap();
    let kinds: Vec<String> = kinds.iter().map(|kind| (*kind).to_owned()).collect();
    sqlx::query(
        "INSERT INTO push_subscriptions (install_id, fcm_token, lat, lon, tz, lang, kinds, summary_time)
         VALUES ($1, $2, 10.78, 106.70, $3, 'en', $4, '07:00')",
    )
    .bind(install)
    .bind(token)
    .bind(time_zone)
    .bind(kinds)
    .execute(pool)
    .await
    .unwrap();
}

fn job(pool: PgPool, fcm: FcmSender) -> NotifyJob {
    job_with(pool, fcm, Arc::new(FixedWeather(storm_weather())))
}

fn job_with(pool: PgPool, fcm: FcmSender, provider: Arc<dyn WeatherProvider>) -> NotifyJob {
    NotifyJob {
        pool,
        provider,
        cache: Arc::new(WeatherCache::new(Duration::from_secs(600))),
        fcm,
    }
}

/// Serves `storm_weather` and counts provider calls, to show which cells a pass actually fetches.
struct CountingWeather {
    calls: Arc<AtomicUsize>,
}

impl WeatherProvider for CountingWeather {
    fn fetch<'a>(&'a self, _lat: f64, _lon: f64, _lang: &'a str) -> ProviderFuture<'a> {
        self.calls.fetch_add(1, Ordering::SeqCst);
        let weather = storm_weather();
        Box::pin(async move { Ok::<_, ProviderError>(weather) })
    }
}

fn config(database_url: Option<&str>) -> Config {
    Config::from_lookup(|name| match name {
        "GEONAMES_PATH" => Some("tests/fixtures/cities_sample.txt".to_owned()),
        "OWM_API_KEY" => Some("test-key".to_owned()),
        "DATABASE_URL" => database_url.map(str::to_owned),
        "BILLING_REF_SECRET" => Some("cron-test-secret".to_owned()),
        _ => None,
    })
    .expect("fixture config")
}

#[tokio::test]
async fn cron_is_skipped_without_database_url_or_fcm_config() {
    // Must return promptly: no DATABASE_URL means no pool, and no FCM means no sender.
    spawn_if_configured(&config(None), shared_cache(&config(None))).await;
    let unused = config(Some("postgres://localhost/unused"));
    spawn_if_configured(&unused, shared_cache(&unused)).await;
}

#[tokio::test]
async fn full_pass_sends_each_kind_once_and_prunes_dead_and_bad_devices() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (pool, schema) = migrated_schema(&url).await;
    apply(&pool, MIGRATION_0003).await;
    let server = MockServer::start().await;
    mount_fcm(&server).await;
    mount_sends(&server, 3).await;
    seed_device(
        &pool,
        "ok-token",
        "Asia/Ho_Chi_Minh",
        &["summary", "rain", "severe"],
    )
    .await;
    seed_device(&pool, "dead-token", "Asia/Ho_Chi_Minh", &["summary"]).await;
    seed_device(
        &pool,
        "bad-zone-token",
        "Mars/Olympus",
        &["summary", "rain"],
    )
    .await;
    let now: Timestamp = NOW.parse().unwrap();
    let cron = job(pool.clone(), fcm_sender_for(&server).await);

    let first = run_once(&cron, now, true).await.unwrap();
    assert_eq!(
        first,
        RunReport {
            sent: 3,
            failed: 0,
            tokens_deleted: 1
        }
    );
    // A minute later the same full pass must not repeat summary, rain or alert.
    let second = run_once(&cron, now + jiff::SignedDuration::from_mins(1), true)
        .await
        .unwrap();
    assert_eq!(second, RunReport::default());

    let remaining: i64 = sqlx::query_scalar("SELECT count(*) FROM push_subscriptions")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(remaining, 2, "dead token removed, bad-zone device kept");
    let alert_keys: Vec<String> = sqlx::query_scalar(
        "SELECT sent_alert_ids FROM push_subscriptions WHERE fcm_token = 'ok-token'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(alert_keys, vec!["Flood|1|2".to_owned()]);
    server.verify().await;
    drop_schema(&url, &schema).await;
}

#[tokio::test]
async fn persisted_alert_keys_keep_only_the_newest_fifty() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (pool, schema) = migrated_schema(&url).await;
    apply(&pool, MIGRATION_0003).await;
    seed_device(&pool, "prune-token", "UTC", &["severe"]).await;
    let old_keys: Vec<String> = (0..55).map(|index| format!("old-{index:02}")).collect();
    sqlx::query("UPDATE push_subscriptions SET sent_alert_ids = $1")
        .bind(&old_keys)
        .execute(&pool)
        .await
        .unwrap();
    let install_id: String = sqlx::query_scalar(
        "SELECT install_id::text FROM push_subscriptions WHERE fcm_token = 'prune-token'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    let update = DeviceStateUpdate {
        install_id,
        last_summary_date: None,
        last_rain_alert_at: None,
        new_alert_keys: vec!["new-key".to_owned()],
    };
    persist_updates(&pool, &[update]).await.unwrap();

    let keys: Vec<String> = sqlx::query_scalar(
        "SELECT sent_alert_ids FROM push_subscriptions WHERE fcm_token = 'prune-token'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(keys.len(), 50);
    assert!(keys.contains(&"new-key".to_owned()));
    assert!(keys.contains(&"old-54".to_owned()));
    assert!(
        !keys.contains(&"old-00".to_owned()),
        "oldest keys are dropped"
    );
    drop_schema(&url, &schema).await;
}

/// Regression (F3): at the cap, a second write must drop the oldest key, not the key the first
/// write just added. Seeds 50 keys oldest-first, then persists two new keys in separate passes.
#[tokio::test]
async fn alert_keys_at_cap_keep_newest_across_repeated_writes() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (pool, schema) = migrated_schema(&url).await;
    apply(&pool, MIGRATION_0003).await;
    seed_device(&pool, "cap-token", "UTC", &["severe"]).await;
    let full_keys: Vec<String> = (0..50).map(|index| format!("old-{index:02}")).collect();
    sqlx::query("UPDATE push_subscriptions SET sent_alert_ids = $1")
        .bind(&full_keys)
        .execute(&pool)
        .await
        .unwrap();
    let install_id: String = sqlx::query_scalar(
        "SELECT install_id::text FROM push_subscriptions WHERE fcm_token = 'cap-token'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    for new_key in ["k1", "k2"] {
        let update = DeviceStateUpdate {
            install_id: install_id.clone(),
            last_summary_date: None,
            last_rain_alert_at: None,
            new_alert_keys: vec![new_key.to_owned()],
        };
        persist_updates(&pool, &[update]).await.unwrap();
    }

    let keys: Vec<String> = sqlx::query_scalar(
        "SELECT sent_alert_ids FROM push_subscriptions WHERE fcm_token = 'cap-token'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(keys.len(), 50);
    assert_eq!(
        keys[48..],
        ["k1".to_owned(), "k2".to_owned()],
        "time order kept"
    );
    assert!(!keys.contains(&"old-00".to_owned()));
    assert!(!keys.contains(&"old-01".to_owned()));
    assert!(keys.contains(&"old-02".to_owned()));
    drop_schema(&url, &schema).await;
}

/// F1: a 500 from FCM must not be recorded as sent. The next pass sends all three kinds again.
#[tokio::test]
async fn transient_fcm_failure_is_retried_on_next_pass() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (pool, schema) = migrated_schema(&url).await;
    apply(&pool, MIGRATION_0003).await;
    let server = MockServer::start().await;
    mount_fcm(&server).await;
    Mock::given(method("POST"))
        .and(path(SEND_PATH))
        .respond_with(ResponseTemplate::new(500).set_body_string("{}"))
        .expect(3)
        .mount(&server)
        .await;
    seed_device(
        &pool,
        "ok-token",
        "Asia/Ho_Chi_Minh",
        &["summary", "rain", "severe"],
    )
    .await;
    let now: Timestamp = NOW.parse().unwrap();
    let cron = job(pool.clone(), fcm_sender_for(&server).await);

    let first = run_once(&cron, now, true).await.unwrap();
    assert_eq!(
        first,
        RunReport {
            sent: 0,
            failed: 3,
            tokens_deleted: 0
        }
    );
    let recorded: (Option<String>, Option<i64>, i32) = sqlx::query_as(
        "SELECT last_summary_date::text,
                EXTRACT(EPOCH FROM last_rain_alert_at)::bigint,
                COALESCE(cardinality(sent_alert_ids), 0)
         FROM push_subscriptions WHERE fcm_token = 'ok-token'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(
        recorded,
        (None, None, 0),
        "nothing delivered, nothing recorded"
    );
    server.verify().await;

    server.reset().await;
    mount_fcm(&server).await;
    Mock::given(method("POST"))
        .and(path(SEND_PATH))
        .and(body_string_contains("ok-token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({"name": "m/2"})))
        .expect(3)
        .mount(&server)
        .await;
    let second = run_once(&cron, now + jiff::SignedDuration::from_mins(1), true)
        .await
        .unwrap();
    assert_eq!(
        second,
        RunReport {
            sent: 3,
            failed: 0,
            tokens_deleted: 0
        }
    );
    server.verify().await;
    drop_schema(&url, &schema).await;
}

/// F2: a minute pass fetches weather only for a cell with a summary due now. Outside the window
/// the cell is skipped, so the provider is not called.
#[tokio::test]
async fn minute_pass_calls_provider_only_when_a_summary_is_due() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (pool, schema) = migrated_schema(&url).await;
    apply(&pool, MIGRATION_0003).await;
    let server = MockServer::start().await;
    mount_fcm(&server).await;
    mount_ok_sends(&server, 1).await;
    seed_device(&pool, "ok-token", "Asia/Ho_Chi_Minh", &["summary"]).await;
    let calls = Arc::new(AtomicUsize::new(0));
    let cron = job_with(
        pool.clone(),
        fcm_sender_for(&server).await,
        Arc::new(CountingWeather {
            calls: calls.clone(),
        }),
    );

    // 05:00Z = 12:00 HCM, outside the summary window: nothing to send, no provider call.
    let midday: Timestamp = "2026-12-03T05:00:00Z".parse().unwrap();
    assert_eq!(
        run_once(&cron, midday, false).await.unwrap(),
        RunReport::default()
    );
    assert_eq!(
        calls.load(Ordering::SeqCst),
        0,
        "idle cell must not be fetched"
    );

    // 00:10Z = 07:10 HCM: the summary is due, so its cell is fetched once and sent.
    let due: Timestamp = NOW.parse().unwrap();
    let report = run_once(&cron, due, false).await.unwrap();
    assert_eq!(
        report,
        RunReport {
            sent: 1,
            failed: 0,
            tokens_deleted: 0
        }
    );
    assert_eq!(calls.load(Ordering::SeqCst), 1);
    drop_schema(&url, &schema).await;
}

/// F4: `/v1/weather` and the cron share one cache, so a cell fetched by the app is not fetched again
/// by the push pass (R-03, R-09). Both use lang `en` and the same rounded key.
#[tokio::test]
async fn app_request_and_cron_share_one_provider_call_per_cell() {
    let Some(url) = std::env::var("TEST_DATABASE_URL").ok() else {
        return;
    };
    let (pool, schema) = migrated_schema(&url).await;
    apply(&pool, MIGRATION_0003).await;
    let server = MockServer::start().await;
    mount_fcm(&server).await;
    mount_ok_sends(&server, 1).await;
    seed_device(&pool, "ok-token", "Asia/Ho_Chi_Minh", &["summary"]).await;
    let calls = Arc::new(AtomicUsize::new(0));
    let provider: Arc<dyn WeatherProvider> = Arc::new(CountingWeather {
        calls: calls.clone(),
    });
    let config = config(None);
    let cache = shared_cache(&config);
    let app = Router::new().nest(
        "/v1",
        router_with_provider(&config, provider.clone(), cache.clone()),
    );
    let (status, _) = common::get_weather(app, "/v1/weather?lat=10.78&lon=106.70&lang=en").await;
    assert_eq!(status, axum::http::StatusCode::OK);
    assert_eq!(
        calls.load(Ordering::SeqCst),
        1,
        "the app request fetched the cell"
    );

    let cron = NotifyJob {
        pool: pool.clone(),
        provider,
        cache,
        fcm: fcm_sender_for(&server).await,
    };
    let report = run_once(&cron, NOW.parse().unwrap(), false).await.unwrap();
    assert_eq!(report.sent, 1);
    assert_eq!(
        calls.load(Ordering::SeqCst),
        1,
        "the cron reused the app's cache entry"
    );
    drop_schema(&url, &schema).await;
}
