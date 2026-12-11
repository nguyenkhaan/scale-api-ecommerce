package notification

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
	"gorm.io/gorm"
)

const (
	NotificationRetryHeader = "notification_retry_attempt"
	NotificationMaxRetries  = 3
	NotificationPrefetch    = 10
)

var ErrNotificationEventConflict = errors.New("notification event ID conflicts with stored content")

type OrderEvent struct {
	EventID       string    `json:"event_id"`
	EventType     EventType `json:"event_type"`
	OrderID       string    `json:"order_id"`
	UserID        string    `json:"user_id"`
	OccurredAt    time.Time `json:"occurred_at"`
	SchemaVersion int       `json:"schema_version"`
}

type Consumer struct {
	database  *gorm.DB
	publisher *ConfirmedPublisher
}

func NewConsumer(database *gorm.DB, publisher *ConfirmedPublisher) (*Consumer, error) {
	if database == nil {
		return nil, errors.New("notification consumer requires a database")
	}
	return &Consumer{database: database, publisher: publisher}, nil
}

func ParseOrderEvent(payload []byte) (OrderEvent, error) {
	if len(payload) == 0 || len(payload) > 4096 {
		return OrderEvent{}, errors.New("notification event payload must be between 1 and 4096 bytes")
	}
	decoder := json.NewDecoder(bytes.NewReader(payload))
	decoder.DisallowUnknownFields()
	var event OrderEvent
	if err := decoder.Decode(&event); err != nil {
		return OrderEvent{}, fmt.Errorf("decode notification event: %w", err)
	}
	if err := decoder.Decode(new(any)); !errors.Is(err, io.EOF) {
		return OrderEvent{}, errors.New("notification event must contain one JSON object")
	}
	if !validUUID(event.EventID) || !validUUID(event.OrderID) || !validUUID(event.UserID) {
		return OrderEvent{}, errors.New("notification event IDs must be UUIDs")
	}
	if event.SchemaVersion != 1 || !knownEventType(event.EventType) || event.OccurredAt.IsZero() {
		return OrderEvent{}, errors.New("notification event has an unsupported type, version or timestamp")
	}
	return event, nil
}

func (consumer *Consumer) Process(ctx context.Context, delivery amqp.Delivery) error {
	event, err := ParseOrderEvent(delivery.Body)
	if err != nil {
		return err
	}
	if delivery.MessageId != "" && delivery.MessageId != event.EventID {
		return errors.New("notification message ID does not match its payload")
	}
	if delivery.Type != "" && delivery.Type != string(event.EventType) {
		return errors.New("notification message type does not match its payload")
	}
	body := notificationBody(event.EventType)
	var stored struct {
		ID       string `gorm:"column:id"`
		Inserted bool   `gorm:"column:inserted"`
	}
	result := consumer.database.WithContext(ctx).Raw(`
		INSERT INTO notifications (event_id, user_id, order_id, type, body, occurred_at)
		VALUES (?, ?, ?, ?, ?, ?)
		ON CONFLICT (event_id) DO UPDATE SET event_id = notifications.event_id
		WHERE notifications.user_id = EXCLUDED.user_id
		  AND notifications.order_id = EXCLUDED.order_id
		  AND notifications.type = EXCLUDED.type
		  AND notifications.body = EXCLUDED.body
		  AND notifications.occurred_at = EXCLUDED.occurred_at
		RETURNING id::text, (xmax = 0) AS inserted`, event.EventID, event.UserID, event.OrderID, string(event.EventType), body, event.OccurredAt,
	).Scan(&stored)
	if result.Error != nil {
		return fmt.Errorf("store order notification: %w", result.Error)
	}
	if result.RowsAffected != 1 {
		return ErrNotificationEventConflict
	}
	recordStored(event.OccurredAt, stored.Inserted)
	return nil
}

func (consumer *Consumer) RetryOrDeadLetter(ctx context.Context, delivery amqp.Delivery) error {
	if consumer.publisher == nil {
		return errors.New("notification consumer has no retry publisher")
	}
	currentAttempt := notificationRetryAttempt(delivery.Headers)
	queue, nextAttempt, deadLetter := RetryDestination(currentAttempt)
	headers := copyAMQPHeaders(delivery.Headers)
	exchange, routingKey := NotificationRetryExchange, retryRoutingKey(queue)
	if deadLetter {
		exchange, routingKey = NotificationDLXExchange, "failed"
		headers["notification_failure_reason"] = "processing failed"
	} else {
		headers[NotificationRetryHeader] = int32(nextAttempt)
	}
	message := amqp.Publishing{
		Headers: headers, ContentType: delivery.ContentType, ContentEncoding: delivery.ContentEncoding,
		DeliveryMode: amqp.Persistent, Priority: delivery.Priority, CorrelationId: delivery.CorrelationId,
		ReplyTo: delivery.ReplyTo, Expiration: delivery.Expiration, MessageId: delivery.MessageId,
		Timestamp: delivery.Timestamp, Type: delivery.Type, UserId: delivery.UserId, AppId: delivery.AppId,
		Body: delivery.Body,
	}
	if err := consumer.publisher.publish(ctx, exchange, routingKey, message); err != nil {
		return err
	}
	if deadLetter {
		recordDelivery(DeliveryOutcomeDeadLettered)
	} else {
		recordDelivery(DeliveryOutcomeRetried)
	}
	return nil
}

func RetryDestination(currentAttempt int) (queue string, nextAttempt int, deadLetter bool) {
	switch currentAttempt {
	case 0:
		return NotificationRetry1sQueue, 1, false
	case 1:
		return NotificationRetry5sQueue, 2, false
	case 2:
		return NotificationRetry30sQueue, 3, false
	default:
		return "", currentAttempt, true
	}
}

func RunNotificationWorker(ctx context.Context, database *gorm.DB, rabbitMQURL string) error {
	for ctx.Err() == nil {
		connection, err := amqp.Dial(rabbitMQURL)
		if err != nil {
			slog.Warn("connect notification worker to RabbitMQ", "error", err)
			if !wait(ctx, time.Second) {
				break
			}
			continue
		}
		consumerChannel, err := connection.Channel()
		if err == nil {
			err = DeclareTopology(consumerChannel)
		}
		if err == nil {
			err = consumerChannel.Qos(NotificationPrefetch, 0, false)
		}
		var publisher *ConfirmedPublisher
		var publisherChannel *amqp.Channel
		if err == nil {
			publisherChannel, err = connection.Channel()
			if err == nil {
				publisher, err = NewConfirmedPublisher(publisherChannel)
			}
		}
		var consumer *Consumer
		if err == nil {
			consumer, err = NewConsumer(database, publisher)
		}
		var deliveries <-chan amqp.Delivery
		if err == nil {
			deliveries, err = consumerChannel.Consume(OrderNotificationsQueue, "", false, false, false, false, nil)
		}
		if err != nil {
			slog.Warn("initialize notification worker", "error", err)
			if consumerChannel != nil {
				_ = consumerChannel.Close()
			}
			if publisherChannel != nil {
				_ = publisherChannel.Close()
			}
			_ = connection.Close()
			if !wait(ctx, time.Second) {
				break
			}
			continue
		}
		consumeNotificationSession(ctx, consumer, consumerChannel, deliveries)
		_ = consumerChannel.Close()
		_ = publisherChannel.Close()
		_ = connection.Close()
		if !wait(ctx, time.Second) {
			break
		}
	}
	return nil
}

func consumeNotificationSession(ctx context.Context, consumer *Consumer, channel *amqp.Channel, deliveries <-chan amqp.Delivery) {
	for ctx.Err() == nil {
		select {
		case <-ctx.Done():
			return
		case delivery, open := <-deliveries:
			if !open {
				return
			}
			if err := consumer.Process(ctx, delivery); err != nil {
				slog.Warn("process notification event", "message_id", delivery.MessageId, "error", err)
				if ctx.Err() != nil {
					return
				}
				if routeErr := consumer.RetryOrDeadLetter(ctx, delivery); routeErr != nil {
					slog.Warn("route failed notification event", "message_id", delivery.MessageId, "error", routeErr)
					recordDelivery(DeliveryOutcomeRequeued)
					if nackErr := delivery.Nack(false, true); nackErr != nil {
						slog.Warn("requeue notification event", "message_id", delivery.MessageId, "error", nackErr)
						return
					}
					continue
				}
			}
			if err := delivery.Ack(false); err != nil {
				slog.Warn("ack notification event", "message_id", delivery.MessageId, "error", err)
				return
			}
			if channel.IsClosed() {
				return
			}
		}
	}
}

func knownEventType(eventType EventType) bool {
	switch eventType {
	case EventOrderPendingPayment, EventOrderConfirmed, EventOrderPaymentFailed, EventOrderCancelled, EventOrderExpired:
		return true
	default:
		return false
	}
}

func notificationBody(eventType EventType) string {
	switch eventType {
	case EventOrderPendingPayment:
		return "Đơn hàng đã được tạo và đang chờ thanh toán."
	case EventOrderConfirmed:
		return "Đơn hàng đã được xác nhận thanh toán."
	case EventOrderPaymentFailed:
		return "Thanh toán đơn hàng không thành công."
	case EventOrderCancelled:
		return "Đơn hàng đã được hủy."
	case EventOrderExpired:
		return "Đơn hàng đã hết thời hạn thanh toán."
	default:
		return "Cập nhật mới về đơn hàng."
	}
}

func notificationRetryAttempt(headers amqp.Table) int {
	if headers == nil {
		return 0
	}
	value, exists := headers[NotificationRetryHeader]
	if !exists {
		return 0
	}
	switch attempt := value.(type) {
	case int32:
		return int(attempt)
	case int64:
		return int(attempt)
	case int:
		return attempt
	default:
		return NotificationMaxRetries
	}
}

func retryRoutingKey(queue string) string {
	switch queue {
	case NotificationRetry1sQueue:
		return "retry.v2.1s"
	case NotificationRetry5sQueue:
		return "retry.v2.5s"
	case NotificationRetry30sQueue:
		return "retry.v2.30s"
	default:
		return ""
	}
}

func copyAMQPHeaders(headers amqp.Table) amqp.Table {
	copy := amqp.Table{}
	for key, value := range headers {
		copy[key] = value
	}
	return copy
}

func validUUID(value string) bool {
	if len(value) != 36 {
		return false
	}
	for index, character := range value {
		switch index {
		case 8, 13, 18, 23:
			if character != '-' {
				return false
			}
		default:
			if !('0' <= character && character <= '9') && !('a' <= character && character <= 'f') && !('A' <= character && character <= 'F') {
				return false
			}
		}
	}
	return true
}
