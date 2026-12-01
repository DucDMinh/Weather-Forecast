-- Additive only: new tables for Play subscriptions and billing events (R-11, decision #52).
-- Existing `installs` table is untouched.

CREATE TABLE play_subscriptions (
    token TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    install_id UUID NOT NULL REFERENCES installs (install_id),
    expires_at TIMESTAMPTZ NOT NULL,
    will_renew BOOLEAN,
    acknowledged BOOLEAN NOT NULL DEFAULT false,
    -- Token chain: set on the OLD row when Play issues a new token that replaces it (linkedPurchaseToken).
    -- OQ#8 transfer to a newer install updates install_id on the same row instead (decision #52).
    superseded_by TEXT,
    last_verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX play_subscriptions_install_id_idx ON play_subscriptions (install_id);

CREATE TABLE billing_events (
    id BIGSERIAL PRIMARY KEY,
    -- Idempotency key for RTDN / verify replays.
    event_key TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL,
    purchase_token TEXT,
    install_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
