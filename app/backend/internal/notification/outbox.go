package notification

import (
	"context"
	"errors"
	"fmt"
	"time"

	"gorm.io/gorm"
)

const (
	OutboxBatchSize   = 50
	OutboxLeasePeriod = 2 * time.Minute
)

var ErrOutboxLeaseLost = errors.New("outbox lease is no longer owned")

type OutboxEvent struct {
	EventID    string
	EventType  string
	Payload    []byte
	OccurredAt time.Time
	Attempts   int
	LeaseToken string
	LeaseUntil time.Time
}

type OutboxStore struct {
	database *gorm.DB
}

func NewOutboxStore(database *gorm.DB) (*OutboxStore, error) {
	if database == nil {
		return nil, errors.New("outbox store requires a database")
	}
	return &OutboxStore{database: database}, nil
}

func (store *OutboxStore) Claim(ctx context.Context, limit int) ([]OutboxEvent, error) {
	if limit < 1 {
		return nil, nil
	}
	if limit > OutboxBatchSize {
		limit = OutboxBatchSize
	}
	var events []OutboxEvent
	err := store.database.WithContext(ctx).Raw(`
		WITH eligible AS (
			SELECT event_id
			FROM outbox_events
			WHERE published_at IS NULL
			  AND next_attempt_at <= clock_timestamp()
			  AND (lease_until IS NULL OR lease_until <= clock_timestamp())
			ORDER BY occurred_at, event_id
			FOR UPDATE SKIP LOCKED
			LIMIT ?
		)
		UPDATE outbox_events AS event
		SET lease_token = gen_random_uuid(),
		    lease_until = clock_timestamp() + interval '2 minutes',
		    attempts = event.attempts + 1
		FROM eligible
		WHERE event.event_id = eligible.event_id
		RETURNING event.event_id::text AS event_id, event.event_type, event.payload,
			event.occurred_at, event.attempts, event.lease_token::text AS lease_token, event.lease_until`, limit,
	).Scan(&events).Error
	if err != nil {
		return nil, fmt.Errorf("claim notification outbox events: %w", err)
	}
	return events, nil
}

func (store *OutboxStore) MarkPublished(ctx context.Context, event OutboxEvent, leaseToken string) (bool, error) {
	result := store.database.WithContext(ctx).Exec(`
		UPDATE outbox_events
		SET published_at = clock_timestamp(), lease_token = NULL, lease_until = NULL
		WHERE event_id = ? AND lease_token = ? AND published_at IS NULL`, event.EventID, leaseToken)
	if result.Error != nil {
		return false, fmt.Errorf("mark outbox event published: %w", result.Error)
	}
	return result.RowsAffected == 1, nil
}

func (store *OutboxStore) Retry(ctx context.Context, event OutboxEvent) error {
	result := store.database.WithContext(ctx).Exec(`
		UPDATE outbox_events
		SET next_attempt_at = clock_timestamp() +
			(LEAST(60, power(2, LEAST(6, GREATEST(attempts - 1, 0)))) * interval '1 second'),
			lease_token = NULL, lease_until = NULL
		WHERE event_id = ? AND lease_token = ? AND published_at IS NULL`, event.EventID, event.LeaseToken)
	if result.Error != nil {
		return fmt.Errorf("schedule outbox event retry: %w", result.Error)
	}
	if result.RowsAffected != 1 {
		return ErrOutboxLeaseLost
	}
	return nil
}
