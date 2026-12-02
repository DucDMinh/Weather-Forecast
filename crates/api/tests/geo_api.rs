//! R-05 geo endpoints through the full application router, backed by the GeoNames-format
//! fixture `tests/fixtures/cities_sample.txt` (Hanoi's alternatenames include "Ha Noi" on purpose).

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;
use weather_api::config::Config;

fn test_config() -> Config {
    Config::from_lookup(|name| match name {
        "GEONAMES_PATH" => Some("tests/fixtures/cities_sample.txt".to_owned()),
        "OWM_API_KEY" => Some("test-key".to_owned()),
        _ => None,
    })
    .expect("test config is valid")
}

async fn get_json(uri: &str) -> (StatusCode, Value) {
    let app = weather_api::app(&test_config()).expect("app builds");
    let response = app
        .oneshot(Request::get(uri).body(Body::empty()).unwrap())
        .await
        .unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let body = serde_json::from_slice(&bytes).unwrap_or_else(|_| panic!("{uri}: body not JSON"));
    (status, body)
}

async fn search_names(query: &str) -> Vec<String> {
    let (status, body) = get_json(&format!("/v1/geo/search?q={query}")).await;
    assert_eq!(status, StatusCode::OK, "q={query}: {body}");
    body["cities"]
        .as_array()
        .unwrap()
        .iter()
        .map(|city| city["name"].as_str().unwrap().to_owned())
        .collect()
}

async fn assert_error(uri: &str, status: StatusCode, code: &str) {
    let (actual_status, body) = get_json(uri).await;
    assert_eq!(actual_status, status, "{uri}: {body}");
    assert_eq!(body["error"]["code"], code, "{uri}: {body}");
}

#[tokio::test]
async fn countries_lists_iso_codes_ascending() {
    let (status, body) = get_json("/v1/geo/countries").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "countries": ["BR", "DE", "JP", "VN"] }));
}

#[tokio::test]
async fn cities_of_country_sorted_by_population_desc() {
    for country in ["VN", "vn"] {
        let (status, body) = get_json(&format!("/v1/geo/cities?country={country}")).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(
            body["cities"][0],
            json!({ "name": "Ho Chi Minh City", "country": "VN", "lat": 10.82302,
                    "lon": 106.62965, "population": 8993082 })
        );
        let names: Vec<&str> = body["cities"]
            .as_array()
            .unwrap()
            .iter()
            .map(|city| city["name"].as_str().unwrap())
            .collect();
        assert_eq!(names, ["Ho Chi Minh City", "Hanoi", "Haiphong"]);
    }
}

#[tokio::test]
async fn cities_unknown_country_is_not_found() {
    assert_error(
        "/v1/geo/cities?country=ZZ",
        StatusCode::NOT_FOUND,
        "not_found",
    )
    .await;
}

#[tokio::test]
async fn cities_invalid_country_is_invalid_params() {
    for uri in [
        "/v1/geo/cities",
        "/v1/geo/cities?country=",
        "/v1/geo/cities?country=VNM",
        "/v1/geo/cities?country=V1",
        "/v1/geo/cities?country=VN&country=JP",
    ] {
        assert_error(uri, StatusCode::BAD_REQUEST, "invalid_params").await;
    }
}

#[tokio::test]
async fn search_is_prefix_and_ignores_accents_and_case() {
    assert_eq!(search_names("HA").await, ["Hanoi", "Haiphong", "Hamburg"]);
    assert_eq!(
        search_names("h%C3%A0").await,
        ["Hanoi", "Haiphong", "Hamburg"]
    );
    assert_eq!(search_names("han").await, ["Hanoi"]);
    assert_eq!(search_names("sao").await, ["São Paulo"]);
    assert_eq!(search_names("S%C3%83O%20p").await, ["São Paulo"]);
}

#[tokio::test]
async fn search_uses_geonames_name_only() {
    // "Ha Noi" and "Saigon" exist only in alternatenames (R-05, decisions #11).
    assert!(search_names("ha%20noi").await.is_empty());
    assert!(search_names("saigon").await.is_empty());
    assert!(search_names("zzz").await.is_empty());
}

#[tokio::test]
async fn search_missing_or_blank_q_is_invalid_params() {
    for uri in [
        "/v1/geo/search",
        "/v1/geo/search?q=",
        "/v1/geo/search?q=%20%20",
    ] {
        assert_error(uri, StatusCode::BAD_REQUEST, "invalid_params").await;
    }
}
