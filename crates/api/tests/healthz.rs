//! R-01: `GET /healthz` returns 200 through the full application router.

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use tower::ServiceExt;
use weather_api::config::Config;

fn test_config() -> Config {
    // Built through the public lookup so this test keeps compiling when Config gains fields.
    Config::from_lookup(|name| match name {
        "GEONAMES_PATH" => Some("tests/fixtures/cities_sample.txt".to_owned()),
        "OWM_API_KEY" => Some("test-key".to_owned()),
        _ => None,
    })
    .expect("test config is valid")
}

#[tokio::test]
async fn healthz_returns_200_ok() {
    let app = weather_api::app(&test_config()).expect("app builds");

    let response = app
        .oneshot(Request::get("/healthz").body(Body::empty()).unwrap())
        .await
        .unwrap();

    assert_eq!(response.status(), StatusCode::OK);
    let body = response.into_body().collect().await.unwrap().to_bytes();
    assert_eq!(&body[..], b"ok");
}
