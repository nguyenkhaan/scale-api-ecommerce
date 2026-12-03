package notification

import (
	"context"
	"errors"
	"fmt"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
)

const (
	OrderEventsExchange       = "salescale.order-events.v1"
	OrderNotificationsQueue   = "salescale.notifications.order-status.v1"
	NotificationRetryExchange = "salescale.notifications.retry.v1"
	NotificationRetry1sQueue  = "salescale.notifications.retry.1s.v2"
	NotificationRetry5sQueue  = "salescale.notifications.retry.5s.v2"
	NotificationRetry30sQueue = "salescale.notifications.retry.30s.v2"
	NotificationDLXExchange   = "salescale.notifications.dlx.v1"
	NotificationDLQ           = "salescale.notifications.dlq.v1"
)

const publishConfirmTimeout = 15 * time.Second

func DeclareTopology(channel *amqp.Channel) error {
	if channel == nil {
		return errors.New("declare notification topology requires an AMQP channel")
	}
	if err := channel.ExchangeDeclare(OrderEventsExchange, "topic", true, false, false, false, nil); err != nil {
		return fmt.Errorf("declare order event exchange: %w", err)
	}
	if err := channel.ExchangeDeclare(NotificationRetryExchange, "direct", true, false, false, false, nil); err != nil {
		return fmt.Errorf("declare notification retry exchange: %w", err)
	}
	if err := channel.ExchangeDeclare(NotificationDLXExchange, "direct", true, false, false, false, nil); err != nil {
		return fmt.Errorf("declare notification dead-letter exchange: %w", err)
	}
	if _, err := channel.QueueDeclare(OrderNotificationsQueue, true, false, false, false, nil); err != nil {
		return fmt.Errorf("declare order notification queue: %w", err)
	}
	if err := channel.QueueBind(OrderNotificationsQueue, "order.*", OrderEventsExchange, false, nil); err != nil {
		return fmt.Errorf("bind order notification queue: %w", err)
	}
	for _, retry := range []struct {
		queue string
		route string
		ttl   int32
	}{
		{NotificationRetry1sQueue, "retry.v2.1s", 1_000},
		{NotificationRetry5sQueue, "retry.v2.5s", 5_000},
		{NotificationRetry30sQueue, "retry.v2.30s", 30_000},
	} {
		arguments := amqp.Table{
			"x-message-ttl": retry.ttl, "x-dead-letter-exchange": OrderEventsExchange,
			"x-dead-letter-routing-key": "order.retry",
		}
		if _, err := channel.QueueDeclare(retry.queue, true, false, false, false, arguments); err != nil {
			return fmt.Errorf("declare notification retry queue %s: %w", retry.queue, err)
		}
		if err := channel.QueueBind(retry.queue, retry.route, NotificationRetryExchange, false, nil); err != nil {
			return fmt.Errorf("bind notification retry queue %s: %w", retry.queue, err)
		}
	}
	if _, err := channel.QueueDeclare(NotificationDLQ, true, false, false, false, nil); err != nil {
		return fmt.Errorf("declare notification dead-letter queue: %w", err)
	}
	if err := channel.QueueBind(NotificationDLQ, "failed", NotificationDLXExchange, false, nil); err != nil {
		return fmt.Errorf("bind notification dead-letter queue: %w", err)
	}
	return nil
}

type ConfirmedPublisher struct {
	channel  *amqp.Channel
	confirms <-chan amqp.Confirmation
	returns  <-chan amqp.Return
}

func NewConfirmedPublisher(channel *amqp.Channel) (*ConfirmedPublisher, error) {
	if channel == nil {
		return nil, errors.New("confirmed publisher requires an AMQP channel")
	}
	if err := channel.Confirm(false); err != nil {
		return nil, fmt.Errorf("enable publisher confirms: %w", err)
	}
	return &ConfirmedPublisher{
		channel:  channel,
		confirms: channel.NotifyPublish(make(chan amqp.Confirmation, 1)),
		returns:  channel.NotifyReturn(make(chan amqp.Return, 1)),
	}, nil
}

func (publisher *ConfirmedPublisher) Publish(ctx context.Context, event OutboxEvent) error {
	if len(event.Payload) == 0 || len(event.Payload) > 4096 {
		return errors.New("outbox event payload must be between 1 and 4096 bytes")
	}
	return publisher.publish(ctx, OrderEventsExchange, event.EventType, amqp.Publishing{
		ContentType:  "application/json",
		DeliveryMode: amqp.Persistent,
		MessageId:    event.EventID,
		Type:         event.EventType,
		Timestamp:    event.OccurredAt,
		Body:         event.Payload,
	})
}

func (publisher *ConfirmedPublisher) publish(ctx context.Context, exchange, routingKey string, message amqp.Publishing) error {
	if err := publisher.channel.PublishWithContext(ctx, exchange, routingKey, true, false, message); err != nil {
		return fmt.Errorf("publish order event: %w", err)
	}
	timer := time.NewTimer(publishConfirmTimeout)
	defer timer.Stop()
	select {
	case confirmation, ok := <-publisher.confirms:
		if !ok {
			return errors.New("publisher confirm channel closed")
		}
		if !confirmation.Ack {
			return errors.New("RabbitMQ rejected order event")
		}
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return errors.New("timed out waiting for RabbitMQ publisher confirm")
	}
	select {
	case returned, ok := <-publisher.returns:
		if ok && returned.MessageId == message.MessageId {
			return fmt.Errorf("RabbitMQ returned unroutable order event: %s", returned.ReplyText)
		}
	default:
	}
	return nil
}
