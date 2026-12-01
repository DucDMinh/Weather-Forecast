//! The OWM API key must never reach logs, even on failure paths. Kept in its own test binary
//! because it installs a process-wide tracing subscriber.

mod common;

use std::sync::{Arc, Mutex};

use weather_api::weather::owm::OWM_CALL_TIMEOUT;
use weather_api::weather::provider::{ProviderError, WeatherProvider};
use wiremock::{MockServer, ResponseTemplate};

use common::*;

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

impl<'a> tracing_subscriber::fmt::MakeWriter<'a> for LogSink {
    type Writer = LogSink;

    fn make_writer(&'a self) -> LogSink {
        self.clone()
    }
}

#[tokio::test]
async fn api_key_never_appears_in_logs_on_any_failure_path() {
    let sink = LogSink::default();
    let subscriber = tracing_subscriber::fmt()
        .with_writer(sink.clone())
        .with_ansi(false)
        .with_max_level(tracing::Level::TRACE)
        .finish();
    // Global default: a thread-local one missed events emitted from the route's cache path.
    // This binary has no other subscriber, so setting it globally is safe.
    let _ = tracing::subscriber::set_global_default(subscriber);

    // 401 (bad key) through the route: logs the failure with status only.
    let server = MockServer::start().await;
    mount(&server, ONECALL_PATH, ResponseTemplate::new(401)).await;
    mount(&server, AIR_PATH, json_reply(AIR_OK)).await;
    let _ = get_weather(
        weather_app(provider_at(&server.uri()), OWM_CALL_TIMEOUT),
        HANOI_URI,
    )
    .await;

    // Transport failure: a reqwest error would embed the request URL (with the key) unless
    // `without_url` strips it. The port is closed because the mock server was dropped.
    let closed = MockServer::start().await;
    let closed_uri = closed.uri();
    drop(closed);
    let transport = provider_at(&closed_uri).fetch(21.03, 105.85, "en").await;
    assert!(matches!(transport, Err(ProviderError::Upstream(_))));

    let logs = sink.text();
    assert!(
        logs.contains("weather upstream failed"),
        "no log captured: {logs}"
    );
    assert!(!logs.contains(KEY), "API key leaked into logs: {logs}");
    assert!(!format!("{transport:?}").contains(KEY));
}
