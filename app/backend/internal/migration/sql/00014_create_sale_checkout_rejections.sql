-- +goose Up
DROP TABLE IF EXISTS sale_checkout_rejections;
CREATE TABLE sale_checkout_rejections (
    idempotency_record_id uuid NOT NULL REFERENCES idempotency_records (id) ON DELETE RESTRICT,
    campaign_id uuid NOT NULL REFERENCES flash_sale_campaigns (id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (idempotency_record_id, campaign_id)
);

CREATE INDEX IF NOT EXISTS sale_checkout_rejections_by_campaign
    ON sale_checkout_rejections (campaign_id, created_at);

-- +goose Down
DROP TABLE sale_checkout_rejections;
