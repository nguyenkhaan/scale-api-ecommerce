package notification

import (
	"context"
	"log/slog"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
	"gorm.io/gorm"
)

func RunOutboxPublisher(ctx context.Context, database *gorm.DB, rabbitMQURL string) error {
	store, err := NewOutboxStore(database)
	if err != nil {
		return err
	}
	for ctx.Err() == nil {
		connection, err := amqp.Dial(rabbitMQURL)
		if err != nil {
			slog.Warn("connect notification publisher to RabbitMQ", "error", err)
			if !wait(ctx, time.Second) {
				break
			}
			continue
		}
		channel, err := connection.Channel()
		if err == nil {
			err = DeclareTopology(channel)
		}
		var publisher *ConfirmedPublisher
		if err == nil {
			publisher, err = NewConfirmedPublisher(channel)
		}
		if err != nil {
			slog.Warn("initialize notification publisher", "error", err)
			if channel != nil {
				_ = channel.Close()
			}
			_ = connection.Close()
			if !wait(ctx, time.Second) {
				break
			}
			continue
		}
		publishOutboxSession(ctx, store, publisher)
		_ = channel.Close()
		_ = connection.Close()
		if !wait(ctx, time.Second) {
			break
		}
	}
	return nil
}

func publishOutboxSession(ctx context.Context, store *OutboxStore, publisher *ConfirmedPublisher) {
	for ctx.Err() == nil {
		// One row per lease keeps the two-minute lease independent of a slow batch of confirms.
		events, err := store.Claim(ctx, 1)
		if err != nil {
			slog.Warn("claim notification outbox event", "error", err)
			if !wait(ctx, time.Second) {
				return
			}
			continue
		}
		if len(events) == 0 {
			if !wait(ctx, time.Second) {
				return
			}
			continue
		}
		event := events[0]
		if err := publisher.Publish(ctx, event); err != nil {
			retryContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
			retryErr := store.Retry(retryContext, event)
			cancel()
			recordPublish(PublishResultFailed)
			slog.Warn("publish notification outbox event", "event_id", event.EventID, "error", err, "retry_error", retryErr)
			if publisher.channel.IsClosed() {
				return
			}
			continue
		}
		published, err := store.MarkPublished(ctx, event, event.LeaseToken)
		if err != nil {
			slog.Warn("complete notification outbox event", "event_id", event.EventID, "error", err)
			continue
		}
		if !published {
			recordPublish(PublishResultLeaseLost)
			slog.Warn("notification outbox lease lost after confirm", "event_id", event.EventID)
			continue
		}
		recordPublish(PublishResultPublished)
	}
}

func wait(ctx context.Context, duration time.Duration) bool {
	timer := time.NewTimer(duration)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}
