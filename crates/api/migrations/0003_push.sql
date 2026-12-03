-- Additive only: push registration per install (R-08, R-11). Existing tables are untouched.

CREATE TABLE push_subscriptions (
    install_id UUID PRIMARY KEY REFERENCES installs (install_id),
    -- One FCM token belongs to at most one install. A PUT from another install moves the token.
    fcm_token TEXT NOT NULL,
    -- Coordinates rounded to 2 decimals in the API layer before storage (same key as the weather cache).
    lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN -90 AND 90),
    lon DOUBLE PRECISION NOT NULL CHECK (lon BETWEEN -180 AND 180),
    tz TEXT NOT NULL,
    lang TEXT NOT NULL,
    -- Enabled notification kinds, validated against the whitelist in push_routes.rs.
    kinds TEXT[] NOT NULL DEFAULT '{}',
    -- Daily summary time, `HH:MM` in the device time zone.
    summary_time TEXT NOT NULL CHECK (summary_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    -- Dedupe state read by the L13 cron (set by the sender, not by PUT).
    last_rain_alert_at TIMESTAMPTZ,
    last_summary_date DATE,
    sent_alert_ids TEXT[] NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX push_subscriptions_fcm_token_idx ON push_subscriptions (fcm_token);
