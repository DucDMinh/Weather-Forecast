//! Geo feature (R-05): countries / cities / search over GeoNames. Routes are mounted under `/v1` by `app()`.
//! Not rate-limited and no header required (decisions #6).

pub mod index;

use std::sync::Arc;

use axum::extract::rejection::QueryRejection;
use axum::extract::{Query, State};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde::{Deserialize, Serialize};

use crate::config::Config;
use crate::error::{AppError, ErrorCode};
use index::{City, GeoIndex};

type SharedIndex = Arc<GeoIndex>;

/// Geo routes (paths relative to `/v1`, e.g. `/geo/countries`). Fallible because the index is
/// loaded from `config.geonames_path` at startup.
pub fn router(config: &Config) -> anyhow::Result<Router> {
    let index = GeoIndex::load(&config.geonames_path)?;
    Ok(Router::new()
        .route("/geo/countries", get(countries))
        .route("/geo/cities", get(cities))
        .route("/geo/search", get(search))
        .with_state(Arc::new(index)))
}

#[derive(Serialize)]
struct CountriesResponse<'a> {
    countries: Vec<&'a str>,
}

#[derive(Serialize)]
struct CitiesResponse<'a> {
    cities: Vec<&'a City>,
}

/// Params are `Option` and the rejection is caught so every bad query yields the R-10
/// envelope instead of Axum's plain-text 400.
#[derive(Deserialize)]
struct CountryParams {
    country: Option<String>,
}

#[derive(Deserialize)]
struct SearchParams {
    q: Option<String>,
}

// Handlers return `Response` because the bodies borrow from the shared index; `into_response`
// serializes before the `Arc` is dropped, so no city data is cloned per request.
async fn countries(State(index): State<SharedIndex>) -> Response {
    Json(CountriesResponse {
        countries: index.countries(),
    })
    .into_response()
}

async fn cities(
    State(index): State<SharedIndex>,
    params: Result<Query<CountryParams>, QueryRejection>,
) -> Result<Response, AppError> {
    let Query(params) = params.map_err(|_| invalid_params("invalid query string"))?;
    let country = params
        .country
        .map(|code| code.trim().to_ascii_uppercase())
        .filter(|code| code.len() == 2 && code.bytes().all(|b| b.is_ascii_uppercase()))
        .ok_or_else(|| invalid_params("country must be a 2-letter ISO 3166-1 alpha-2 code"))?;
    let cities = index.cities(&country).ok_or_else(|| {
        AppError::new(
            ErrorCode::NotFound,
            format!("no cities for country {country}"),
        )
    })?;
    Ok(Json(CitiesResponse {
        cities: cities.iter().collect(),
    })
    .into_response())
}

async fn search(
    State(index): State<SharedIndex>,
    params: Result<Query<SearchParams>, QueryRejection>,
) -> Result<Response, AppError> {
    let Query(params) = params.map_err(|_| invalid_params("invalid query string"))?;
    let query = params
        .q
        .filter(|q| !q.trim().is_empty())
        .ok_or_else(|| invalid_params("q must contain at least 1 non-space character"))?;
    Ok(Json(CitiesResponse {
        cities: index.search(&query),
    })
    .into_response())
}

fn invalid_params(message: &str) -> AppError {
    AppError::new(ErrorCode::InvalidParams, message)
}
