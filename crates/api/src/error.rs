//! Shared API error contract (R-10): every error response is
//! `{ "error": { "code": "<code>", "message": "<text>" } }` with a fixed HTTP status per code.

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Serialize;

/// Machine-readable error codes. Serialized as snake_case (e.g. `invalid_params`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    InvalidParams,
    PurchaseInvalid,
    NotFound,
    RateLimited,
    UpstreamUnavailable,
    QuotaExceeded,
}

impl ErrorCode {
    /// HTTP status mandated by R-10 for this code.
    pub fn status(self) -> StatusCode {
        match self {
            ErrorCode::InvalidParams | ErrorCode::PurchaseInvalid => StatusCode::BAD_REQUEST,
            ErrorCode::NotFound => StatusCode::NOT_FOUND,
            ErrorCode::RateLimited => StatusCode::TOO_MANY_REQUESTS,
            ErrorCode::UpstreamUnavailable | ErrorCode::QuotaExceeded => {
                StatusCode::SERVICE_UNAVAILABLE
            }
        }
    }
}

/// Error returned by handlers; converts into the R-10 JSON envelope.
#[derive(Debug, thiserror::Error)]
#[error("{code:?}: {message}")]
pub struct AppError {
    pub code: ErrorCode,
    pub message: String,
}

impl AppError {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

#[derive(Serialize)]
struct ErrorEnvelope<'a> {
    error: ErrorDetail<'a>,
}

#[derive(Serialize)]
struct ErrorDetail<'a> {
    code: ErrorCode,
    message: &'a str,
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let envelope = ErrorEnvelope {
            error: ErrorDetail {
                code: self.code,
                message: &self.message,
            },
        };
        (self.code.status(), Json(envelope)).into_response()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use http_body_util::BodyExt;
    use serde_json::{Value, json};

    const ALL_CODES: [(ErrorCode, &str, u16); 6] = [
        (ErrorCode::InvalidParams, "invalid_params", 400),
        (ErrorCode::PurchaseInvalid, "purchase_invalid", 400),
        (ErrorCode::NotFound, "not_found", 404),
        (ErrorCode::RateLimited, "rate_limited", 429),
        (ErrorCode::UpstreamUnavailable, "upstream_unavailable", 503),
        (ErrorCode::QuotaExceeded, "quota_exceeded", 503),
    ];

    #[test]
    fn each_code_maps_to_r10_status() {
        for (code, _, status) in ALL_CODES {
            assert_eq!(code.status().as_u16(), status, "{code:?}");
        }
    }

    #[tokio::test]
    async fn response_is_r10_envelope_with_matching_status() {
        for (code, wire_code, status) in ALL_CODES {
            let response = AppError::new(code, "something went wrong").into_response();
            assert_eq!(response.status().as_u16(), status, "{code:?}");

            let bytes = response.into_body().collect().await.unwrap().to_bytes();
            let body: Value = serde_json::from_slice(&bytes).unwrap();
            assert_eq!(
                body,
                json!({ "error": { "code": wire_code, "message": "something went wrong" } })
            );
        }
    }
}
