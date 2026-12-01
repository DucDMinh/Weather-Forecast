//! Push subscriptions and scheduled notifications.

pub mod cron;
pub mod fcm;
pub mod push_routes;
pub mod select;

use axum::Router;

pub(crate) fn router() -> Router {
    push_routes::router()
}
