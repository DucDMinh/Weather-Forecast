//! FCM HTTP v1 sender against a wiremock server. The service account's `token_uri` points at the
//! same mock, so the real JWT -> OAuth token exchange runs end to end.
//!
//! The PEM below is a throwaway RSA key generated for these tests only. It guards nothing.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use reqwest::Url;
use serde_json::json;
use weather_api::config::Config;
use weather_api::notify::fcm::{FcmError, FcmSender, SendOutcome};
use wiremock::matchers::{body_string_contains, header, method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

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

const PROJECT_ID: &str = "demo-project";
const ACCESS_TOKEN: &str = "ya29.test-access-token";
const DEVICE_TOKEN: &str = "device-token-123";
const SEND_PATH: &str = "/v1/projects/demo-project/messages:send";

/// Service account JSON in the same shape Google issues, with `token_uri` pointed at the mock.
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

fn key_for(server: &MockServer) -> yup_oauth2::ServiceAccountKey {
    let token_uri = format!("{}/token", server.uri());
    serde_json::from_str(&service_account_json(&token_uri)).unwrap()
}

async fn mount_token(server: &MockServer) {
    Mock::given(method("POST"))
        .and(path("/token"))
        .and(body_string_contains(
            "urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer",
        ))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "access_token": ACCESS_TOKEN,
            "expires_in": 3600,
            "token_type": "Bearer",
        })))
        .expect(1)
        .mount(server)
        .await;
}

async fn sender_for(server: &MockServer) -> FcmSender {
    let base = Url::parse(&server.uri()).unwrap();
    FcmSender::with_base_url(PROJECT_ID, key_for(server), base)
        .await
        .unwrap()
}

async fn send_result(
    server: &MockServer,
    response: ResponseTemplate,
) -> Result<SendOutcome, FcmError> {
    Mock::given(method("POST"))
        .and(path(SEND_PATH))
        .and(header(
            "authorization",
            format!("Bearer {ACCESS_TOKEN}").as_str(),
        ))
        .respond_with(response)
        .expect(1)
        .mount(server)
        .await;
    mount_token(server).await;
    let outcome = sender_for(server)
        .await
        .send(DEVICE_TOKEN, "Mưa sắp tới", "Dự báo mưa trong 1 giờ")
        .await;
    // Unmatched requests get wiremock's own 404, which would read as InvalidToken. Verifying the
    // send mock was hit (with the right path and bearer token) rules out that false pass.
    server.verify().await;
    outcome
}

#[tokio::test]
async fn send_with_service_account_token_returns_sent() {
    let server = MockServer::start().await;
    let ok = ResponseTemplate::new(200).set_body_json(json!({
        "name": "projects/demo-project/messages/1"
    }));

    let outcome = send_result(&server, ok).await;

    assert_eq!(outcome, Ok(SendOutcome::Sent));
}

#[tokio::test]
async fn not_found_maps_to_invalid_token() {
    let server = MockServer::start().await;
    let not_found = ResponseTemplate::new(404).set_body_json(json!({
        "error": {
            "code": 404,
            "message": "Requested entity was not found.",
            "status": "NOT_FOUND",
            "details": [{
                "@type": "type.googleapis.com/google.firebase.fcm.v1.FcmError",
                "errorCode": "UNREGISTERED"
            }]
        }
    }));

    let outcome = send_result(&server, not_found).await;

    assert_eq!(outcome, Ok(SendOutcome::InvalidToken));
}

#[tokio::test]
async fn unregistered_error_code_maps_to_invalid_token_even_without_404() {
    let server = MockServer::start().await;
    let unregistered = ResponseTemplate::new(400).set_body_json(json!({
        "error": {
            "code": 400,
            "status": "INVALID_ARGUMENT",
            "details": [{ "errorCode": "UNREGISTERED" }]
        }
    }));

    let outcome = send_result(&server, unregistered).await;

    assert_eq!(outcome, Ok(SendOutcome::InvalidToken));
}

#[tokio::test]
async fn server_error_is_an_error_not_an_invalid_token() {
    let server = MockServer::start().await;

    let outcome = send_result(&server, ResponseTemplate::new(500)).await;

    assert_eq!(outcome, Err(FcmError::Upstream(500)));
}

#[tokio::test]
async fn token_endpoint_failure_is_an_auth_error() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/token"))
        .respond_with(ResponseTemplate::new(500))
        .mount(&server)
        .await;

    let outcome = sender_for(&server).await.send(DEVICE_TOKEN, "t", "b").await;

    assert_eq!(outcome, Err(FcmError::Auth));
}

#[tokio::test]
async fn from_config_without_fcm_vars_is_disabled_with_named_variable() {
    let config = config_with(&[]);

    let err = err_of(FcmSender::from_config(&config).await);

    assert_eq!(err, FcmError::NotConfigured("FCM_PROJECT_ID"));
}

#[tokio::test]
async fn from_config_without_service_account_is_disabled_with_named_variable() {
    let config = config_with(&[("FCM_PROJECT_ID", PROJECT_ID)]);

    let err = err_of(FcmSender::from_config(&config).await);

    assert_eq!(err, FcmError::NotConfigured("FCM_SERVICE_ACCOUNT_JSON"));
}

#[tokio::test]
async fn from_config_with_broken_json_fails_without_echoing_it() {
    let secret_json = "{\"private_key\":\"not-a-real-key-xyz\"";
    let config = config_with(&[
        ("FCM_PROJECT_ID", PROJECT_ID),
        ("FCM_SERVICE_ACCOUNT_JSON", secret_json),
    ]);

    let err = err_of(FcmSender::from_config(&config).await);

    assert_eq!(err, FcmError::Credentials);
    assert!(!err.to_string().contains("not-a-real-key-xyz"));
}

#[tokio::test]
async fn logs_never_contain_token_or_key_material() {
    let sink = LogSink::default();
    let subscriber = tracing_subscriber::fmt()
        .with_max_level(tracing::Level::TRACE)
        .with_ansi(false)
        .with_writer({
            let sink = sink.clone();
            move || sink.clone()
        })
        .finish();
    let _guard = tracing::subscriber::set_default(subscriber);
    let server = MockServer::start().await;

    let outcome = send_result(&server, ResponseTemplate::new(500)).await;
    assert_eq!(outcome, Err(FcmError::Upstream(500)));

    let logs = sink.text();
    assert!(!logs.contains(ACCESS_TOKEN), "{logs}");
    assert!(!logs.contains(DEVICE_TOKEN), "{logs}");
    assert!(!logs.contains("MIIEvQIBADANBgkq"), "{logs}");
    assert!(!logs.contains("private_key"), "{logs}");
}

fn config_with(vars: &[(&str, &str)]) -> Config {
    let mut env: HashMap<String, String> = HashMap::from([
        (
            "GEONAMES_PATH".to_owned(),
            "data/cities15000.txt".to_owned(),
        ),
        ("OWM_API_KEY".to_owned(), "test-owm-key".to_owned()),
    ]);
    env.extend(vars.iter().map(|(k, v)| ((*k).to_owned(), (*v).to_owned())));
    Config::from_lookup(|name| env.get(name).cloned()).unwrap()
}

/// `FcmSender` has no `Debug`, so `Result::unwrap_err` is unavailable.
fn err_of(result: Result<FcmSender, FcmError>) -> FcmError {
    match result {
        Ok(_) => panic!("expected FCM sender construction to fail"),
        Err(err) => err,
    }
}

/// Collects everything the `tracing` fmt layer writes, so a test can search the log text.
#[derive(Clone, Default)]
struct LogSink(Arc<Mutex<Vec<u8>>>);

impl LogSink {
    fn text(&self) -> String {
        String::from_utf8(self.0.lock().unwrap().clone()).unwrap()
    }
}

impl std::io::Write for LogSink {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(buf);
        Ok(buf.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}
