-- +goose Up
CREATE TABLE outbox_events (
    event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_type text NOT NULL CHECK (aggregate_type = 'order'),
    aggregate_id uuid NOT NULL REFERENCES orders (id) ON DELETE RESTRICT,
    event_type text NOT NULL CHECK (event_type IN (
        'order.pending_payment', 'order.confirmed', 'order.payment_failed',
        'order.cancelled', 'order.expired'
    )),
    payload jsonb NOT NULL CHECK (octet_length(payload::text) <= 4096),
    occurred_at timestamptz NOT NULL,
    published_at timestamptz,
    attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    next_attempt_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    lease_token uuid,
    lease_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK ((lease_token IS NULL) = (lease_until IS NULL))
);

CREATE INDEX outbox_events_pending_delivery
    ON outbox_events (next_attempt_at, occurred_at, event_id)
    WHERE published_at IS NULL;

CREATE TABLE notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id uuid NOT NULL UNIQUE REFERENCES outbox_events (event_id) ON DELETE RESTRICT,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    order_id uuid NOT NULL REFERENCES orders (id) ON DELETE RESTRICT,
    type text NOT NULL CHECK (type IN (
        'order.pending_payment', 'order.confirmed', 'order.payment_failed',
        'order.cancelled', 'order.expired'
    )),
    body varchar(240) NOT NULL,
    occurred_at timestamptz NOT NULL,
    read_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX notifications_by_owner_time
    ON notifications (user_id, occurred_at DESC, id DESC);

-- +goose Down
DROP TABLE notifications;
DROP TABLE outbox_events;
