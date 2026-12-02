#[path = "../../tests/common/schema.rs"]
mod schema;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use axum::{Extension, Router};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;
use uuid::Uuid;
use wiremock::matchers::{header, method, path};
use wiremock::{Mock, MockBuilder, MockServer, ResponseTemplate};

use super::play::PlayClient;
use crate::app;
use crate::config::{BillingRefSecret, Config};

const PLAY_SCOPE_PATH: &str = "/applications/app.liveweather.android/purchases";

fn config() -> Config {
    Config::from_lookup(|key| match key {
        "GEONAMES_PATH" => Some("tests/fixtures/cities_sample.txt".to_owned()),
        // Config requires an OWM key; these billing tests never reach the weather route.
        "OWM_API_KEY" => Some("test-key".to_owned()),
        _ => None,
    })
    .unwrap()
}

async fn request(router: &Router, install: Uuid, token: Option<&str>) -> (StatusCode, Value) {
    let request = match token {
        Some(token) => Request::post("/v1/billing/verify")
            .header("content-type", "application/json")
            .body(Body::from(json!({ "purchaseToken": token }).to_string())),
        None => Request::get("/v1/me").body(Body::empty()),
    };
    let mut request = request.unwrap();
    request
        .headers_mut()
        .insert("x-install-id", install.to_string().parse().unwrap());
    let response = router.clone().oneshot(request).await.unwrap();
    let status = response.status();
    let body = response.into_body().collect().await.unwrap().to_bytes();
    (status, serde_json::from_slice(&body).unwrap())
}

fn lookup(token: &str) -> MockBuilder {
    Mock::given(method("GET"))
        .and(path(format!(
            "{PLAY_SCOPE_PATH}/subscriptionsv2/tokens/{token}"
        )))
        .and(header("authorization", "Bearer mock-play-access"))
}

fn purchase(state: &str, expiry: &str, acknowledged: bool, auto_renew: bool) -> Value {
    json!({
        "subscriptionState": format!("SUBSCRIPTION_STATE_{state}"),
        "acknowledgementState": if acknowledged {
            "ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED"
        } else {
            "ACKNOWLEDGEMENT_STATE_PENDING"
        },
        "lineItems": [{
            "productId": "vip_yearly",
            "expiryTime": expiry,
            "autoRenewingPlan": { "autoRenewEnabled": auto_renew }
        }]
    })
}

async fn mock_purchase(server: &MockServer, token: &str, response: ResponseTemplate) {
    lookup(token).respond_with(response).mount(server).await;
}

#[tokio::test]
async fn rejects_empty_tokens_and_reports_missing_config() {
    let router = app(&config()).unwrap();
    let install = Uuid::new_v4();
    let (status, body) = request(&router, install, Some("")).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"]["code"], "purchase_invalid");
    let (status, body) = request(&router, install, Some("valid-shape")).await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["error"]["code"], "upstream_unavailable");
}

#[tokio::test]
async fn verifies_and_transfers_tokens_and_refreshes_vip() {
    let Ok(url) = std::env::var("TEST_DATABASE_URL") else {
        return;
    };
    let (pool, schema) = schema::migrated_schema(&url).await;
    let server = MockServer::start().await;
    let play = PlayClient::mock(format!("{}/", server.uri()).parse().unwrap(), 21_600);
    let router = app(&config())
        .unwrap()
        .layer(Extension(pool.clone()))
        .layer(Extension(play))
        .layer(Extension(BillingRefSecret::new("fixture")));

    let first = Uuid::new_v4();
    let second = Uuid::new_v4();
    let future = "2099-01-02T00:00:00.000Z";
    mock_purchase(
        &server,
        "active",
        ResponseTemplate::new(200).set_body_json(purchase("ACTIVE", future, false, true)),
    )
    .await;
    Mock::given(method("POST"))
        .and(path(format!(
            "{PLAY_SCOPE_PATH}/subscriptions/vip_yearly/tokens/active:acknowledge"
        )))
        .respond_with(ResponseTemplate::new(204))
        .expect(1)
        .mount(&server)
        .await;
    let (status, body) = request(&router, first, Some("active")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["vip"]["active"], true);
    assert_eq!(body["firstPurchase"], true);
    server.verify().await;
    server.reset().await;
    mock_purchase(
        &server,
        "active",
        ResponseTemplate::new(200).set_body_json(purchase("ACTIVE", future, true, true)),
    )
    .await;
    let (_, body) = request(&router, first, Some("active")).await;
    assert_eq!(body["firstPurchase"], false);
    // An overlapping /me refresh may already have stored a newer reading when verify commits.
    sqlx::query("UPDATE play_subscriptions SET last_verified_at = now() + interval '1 minute'")
        .execute(&pool)
        .await
        .unwrap();
    server.reset().await;
    mock_purchase(
        &server,
        "active",
        ResponseTemplate::new(200).set_body_json(purchase("CANCELED", future, true, false)),
    )
    .await;
    let (_, body) = request(&router, second, Some("active")).await;
    assert_eq!(body["firstPurchase"], false);
    assert_eq!(body["vip"]["active"], true);
    assert_eq!(body["vip"]["willRenew"], true);
    let (_, body) = request(&router, first, None).await;
    assert_eq!(body["vip"]["active"], false);
    let (subscriptions, events): (i64, i64) = sqlx::query_as(
        "SELECT (SELECT COUNT(*) FROM play_subscriptions), (SELECT COUNT(*) FROM billing_events)",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!((subscriptions, events), (1, 1));

    sqlx::query("UPDATE play_subscriptions SET last_verified_at = now() - interval '7 hours'")
        .execute(&pool)
        .await
        .unwrap();
    server.reset().await;
    mock_purchase(&server, "active", ResponseTemplate::new(503)).await;
    let (_, body) = request(&router, second, None).await;
    assert_eq!(body["vip"]["active"], true);
    server.reset().await;
    mock_purchase(
        &server,
        "active",
        ResponseTemplate::new(200).set_body_json(purchase("CANCELED", future, true, false)),
    )
    .await;
    let (_, body) = request(&router, second, None).await;
    assert_eq!(body["vip"]["active"], true);
    assert_eq!(body["vip"]["willRenew"], false);

    sqlx::query("UPDATE play_subscriptions SET expires_at = now() - interval '1 minute'")
        .execute(&pool)
        .await
        .unwrap();
    server.reset().await;
    mock_purchase(
        &server,
        "active",
        ResponseTemplate::new(200).set_body_json(purchase("ACTIVE", future, true, true)),
    )
    .await;
    let (_, body) = request(&router, second, None).await;
    assert_eq!(body["vip"]["active"], true);
    assert_eq!(body["vip"]["willRenew"], true);

    mock_purchase(
        &server,
        "pending",
        ResponseTemplate::new(200)
            .set_body_json(json!({ "subscriptionState": "SUBSCRIPTION_STATE_PENDING" })),
    )
    .await;
    mock_purchase(
        &server,
        "expired",
        ResponseTemplate::new(200).set_body_json(purchase(
            "EXPIRED",
            "2000-01-01T00:00:00Z",
            false,
            false,
        )),
    )
    .await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(500))
        .expect(0)
        .mount(&server)
        .await;
    for token in ["pending", "expired"] {
        let (status, body) = request(&router, first, Some(token)).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(body["vip"]["active"], false);
        assert_eq!(body["firstPurchase"], false);
    }

    let mut replacement = purchase("ACTIVE", future, true, true);
    replacement["linkedPurchaseToken"] = json!("active");
    mock_purchase(
        &server,
        "replacement",
        ResponseTemplate::new(200).set_body_json(replacement),
    )
    .await;
    let (_, body) = request(&router, first, Some("replacement")).await;
    assert_eq!(body["vip"]["active"], true);
    let (_, body) = request(&router, second, None).await;
    assert_eq!(body["vip"]["active"], false);

    let mut new_purchase = purchase("ACTIVE", future, true, true);
    new_purchase["linkedPurchaseToken"] = json!("unknown-old");
    mock_purchase(
        &server,
        "new-first",
        ResponseTemplate::new(200).set_body_json(new_purchase),
    )
    .await;
    mock_purchase(
        &server,
        "unknown-old",
        ResponseTemplate::new(200).set_body_json(purchase("CANCELED", future, true, false)),
    )
    .await;
    let (_, body) = request(&router, second, Some("new-first")).await;
    assert_eq!(body["vip"]["active"], true);
    let late_install = Uuid::new_v4();
    let (_, body) = request(&router, late_install, Some("unknown-old")).await;
    assert_eq!(body["vip"]["active"], false);
    assert_eq!(body["firstPurchase"], false);

    mock_purchase(&server, "invalid", ResponseTemplate::new(404)).await;
    let (status, body) = request(&router, first, Some("invalid")).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"]["code"], "purchase_invalid");
    assert!(!body.to_string().contains("\"invalid\""));
    server.verify().await;
    pool.close().await;
    let (status, body) = request(&router, first, None).await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(body["error"]["code"], "upstream_unavailable");
    schema::drop_schema(&url, &schema).await;
}
