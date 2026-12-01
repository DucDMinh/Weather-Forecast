CREATE TABLE installs (
    install_id UUID PRIMARY KEY,
    billing_ref TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
