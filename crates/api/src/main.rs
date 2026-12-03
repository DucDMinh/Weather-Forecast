//! Binary entry point: load config, build the router, serve until Ctrl-C / SIGTERM.

use std::net::SocketAddr;

use anyhow::Context;
use tracing_subscriber::Layer;
use tracing_subscriber::filter::{EnvFilter, FilterExt, filter_fn};
use tracing_subscriber::layer::SubscriberExt;
use tracing_subscriber::util::SubscriberInitExt;
use weather_api::config::Config;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let env = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    // These dependencies can log OAuth responses or Play URLs (which include purchase tokens).
    let redact_play_transport = filter_fn(|metadata| {
        let target = metadata.target().split("::").next().unwrap_or_default();
        !matches!(
            target,
            "yup_oauth2" | "reqwest" | "hyper" | "hyper_util" | "h2"
        )
    });
    tracing_subscriber::registry()
        .with(tracing_subscriber::fmt::layer().with_filter(env.and(redact_play_transport)))
        .init();

    // Returning the error (instead of panicking) prints a clear "missing required env var X".
    let config = Config::from_env().context("invalid configuration")?;
    // One cache for the app routes and the notify cron, so both share each cell's OWM fetch (R-03).
    let weather_cache = weather_api::weather::shared_cache(&config);
    let app = weather_api::app_with_database_and_cache(&config, weather_cache.clone())
        .await
        .context("failed to build application")?;

    // No-op unless DATABASE_URL and FCM are both set; never fails startup.
    weather_api::notify::cron::spawn_if_configured(&config, weather_cache).await;

    let listener = tokio::net::TcpListener::bind(config.bind_addr)
        .await
        .with_context(|| format!("failed to bind {}", config.bind_addr))?;
    tracing::info!(addr = %config.bind_addr, "weather-api listening");

    // ConnectInfo lets the rate limiter key header-less requests by source IP (decision #6).
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await
    .context("server error")
}

/// Resolves on Ctrl-C, or on SIGTERM on Unix (sent by container runtimes on stop).
async fn shutdown_signal() {
    let ctrl_c = async {
        if let Err(err) = tokio::signal::ctrl_c().await {
            tracing::error!(%err, "failed to listen for Ctrl-C");
            std::future::pending::<()>().await;
        }
    };

    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut signal) => {
                signal.recv().await;
            }
            Err(err) => {
                tracing::error!(%err, "failed to listen for SIGTERM");
                std::future::pending::<()>().await;
            }
        }
    };
    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        () = ctrl_c => {},
        () = terminate => {},
    }
    tracing::info!("shutdown signal received");
}
