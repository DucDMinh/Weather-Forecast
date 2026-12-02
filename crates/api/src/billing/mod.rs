//! Google Play billing routes.

pub mod play;
pub mod verify;

use axum::Router;

pub(crate) fn router() -> Router {
    verify::router()
}

#[cfg(test)]
mod tests;
