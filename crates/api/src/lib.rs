//! weather-api: Axum backend. `app()` builds the full router; `main.rs` only binds and serves.
//!
//! Feature modules own their routes and mount them under `/v1`.

pub mod billing;
pub mod config;
mod db;
pub mod error;
pub mod geo;
pub mod installs;
pub mod me;
pub mod notify;
pub mod ratelimit;
pub mod weather;

use std::sync::Arc;

use axum::routing::get;
use axum::{Extension, Router};
use tower_http::trace::TraceLayer;

use crate::config::Config;
use crate::weather::provider::WeatherProvider;
use crate::weather::routes::SharedWeatherCache;

/// Builds the application router. Fallible because feature modules may load data at startup
/// (e.g. the GeoNames index from `GEONAMES_PATH`).
pub fn app(config: &Config) -> anyhow::Result<Router> {
    app_with_cache(config, weather::shared_cache(config))
}

/// Same as [`app`], but the weather route uses `cache`. The binary passes the same cache to the
/// notify cron so both share one entry per cell.
pub fn app_with_cache(config: &Config, cache: SharedWeatherCache) -> anyhow::Result<Router> {
    assemble_app(config, weather::router(config, cache)?)
}

/// Same router as [`app`] but with the weather provider injected. Tests use this to serve
/// `FixtureProvider` without calling OWM; the production binary never reaches it.
pub fn app_with_weather_provider(
    config: &Config,
    provider: Arc<dyn WeatherProvider>,
) -> anyhow::Result<Router> {
    let cache = weather::shared_cache(config);
    assemble_app(
        config,
        weather::router_with_provider(config, provider, cache),
    )
}

fn assemble_app(config: &Config, weather_routes: Router) -> anyhow::Result<Router> {
    let v1 = Router::new()
        .merge(weather_routes)
        .merge(geo::router(config)?)
        .merge(me::router(config))
        .merge(billing::router(config))
        .merge(notify::router());

    Ok(Router::new()
        .route("/healthz", get(healthz))
        .nest("/v1", v1)
        .layer(TraceLayer::new_for_http()))
}

/// Builds the server router and connects to Postgres when configured.
pub async fn app_with_database(config: &Config) -> anyhow::Result<Router> {
    app_with_database_and_cache(config, weather::shared_cache(config)).await
}

/// [`app_with_database`] with the weather cache supplied by the caller (see [`app_with_cache`]).
pub async fn app_with_database_and_cache(
    config: &Config,
    cache: SharedWeatherCache,
) -> anyhow::Result<Router> {
    let mut router = app_with_cache(config, cache)?;
    match (
        &config.google_play_package,
        &config.google_play_service_account,
    ) {
        (Some(package), Some(account)) => {
            let play = billing::play::PlayClient::new(
                package.clone(),
                account.key()?,
                config.play_requery_ttl_secs,
            )
            .await?;
            router = router.layer(Extension(play));
        }
        (Some(_), None) => anyhow::bail!("missing GOOGLE_PLAY_SERVICE_ACCOUNT_JSON"),
        (None, Some(_)) => anyhow::bail!("missing GOOGLE_PLAY_PACKAGE"),
        (None, None) => {}
    }
    match (&config.database_url, &config.billing_ref_secret) {
        (Some(url), Some(secret)) => Ok(router
            .layer(Extension(db::connect(url).await?))
            .layer(Extension(secret.clone()))),
        (Some(_), None) => anyhow::bail!("BILLING_REF_SECRET is required when DATABASE_URL is set"),
        (None, _) => Ok(router),
    }
}

/// R-01: liveness probe for deploy health checks.
async fn healthz() -> &'static str {
    "ok"
}
