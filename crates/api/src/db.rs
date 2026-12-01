//! Optional Postgres connection for routes backed by persistent storage.

use std::time::Duration;

use reqwest::Url;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions, PgSslMode};
use sqlx::{ConnectOptions, PgPool};

use crate::config::DatabaseUrl;

pub(crate) async fn connect(url: &DatabaseUrl) -> anyhow::Result<PgPool> {
    PgPoolOptions::new()
        .acquire_timeout(Duration::from_secs(5))
        .connect_with(connection_options(url.expose())?)
        .await
        .map_err(|_| anyhow::anyhow!("could not connect to Postgres using DATABASE_URL"))
}

fn connection_options(value: &str) -> anyhow::Result<PgConnectOptions> {
    let options = Url::parse(value)
        .ok()
        .filter(|url| matches!(url.scheme(), "postgres" | "postgresql"))
        .and_then(|url| {
            // SQLx logs unknown query parameters, including their values.
            let options =
                tracing::subscriber::with_default(tracing_subscriber::registry(), || {
                    PgConnectOptions::from_url(&url).ok()
                })?;
            let has_ssl_mode = url
                .query_pairs()
                .any(|(key, _)| matches!(key.as_ref(), "sslmode" | "ssl-mode"));
            Some(if has_ssl_mode {
                options
            } else {
                options.ssl_mode(PgSslMode::VerifyFull)
            })
        });
    options.ok_or_else(|| anyhow::anyhow!("DATABASE_URL is not a valid Postgres connection URL"))
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicUsize, Ordering};

    use tracing::{Event, Subscriber};
    use tracing_subscriber::Layer;
    use tracing_subscriber::layer::{Context, SubscriberExt};

    use super::*;

    #[test]
    fn postgres_verifies_tls_by_default_and_preserves_explicit_mode() {
        let default = connection_options("postgres://localhost/db").unwrap();
        assert!(matches!(default.get_ssl_mode(), PgSslMode::VerifyFull));
        for key in ["sslmode", "ssl-mode"] {
            let local =
                connection_options(&format!("postgresql://localhost/db?{key}=disable")).unwrap();
            assert!(matches!(local.get_ssl_mode(), PgSslMode::Disable));
        }
    }

    #[test]
    fn parsing_database_url_emits_no_sqlx_events() {
        struct CountSqlxEvents(Arc<AtomicUsize>);

        impl<S: Subscriber> Layer<S> for CountSqlxEvents {
            fn on_event(&self, event: &Event<'_>, _context: Context<'_, S>) {
                let fields = event.metadata().fields();
                if fields.field("key").is_some() && fields.field("value").is_some() {
                    self.0.fetch_add(1, Ordering::Relaxed);
                }
            }
        }

        let events = Arc::new(AtomicUsize::new(0));
        let subscriber = tracing_subscriber::registry().with(CountSqlxEvents(events.clone()));
        tracing::subscriber::with_default(subscriber, || {
            let value = "postgres://localhost/db?passwrod=private-value";
            PgConnectOptions::from_url(&Url::parse(value).unwrap()).unwrap();
            let unredacted_events = events.load(Ordering::Relaxed);
            assert!(unredacted_events > 0);
            connection_options(value).unwrap();
            assert_eq!(events.load(Ordering::Relaxed), unredacted_events);
        });
    }
}
