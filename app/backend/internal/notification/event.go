package notification

import (
	"errors"
	"fmt"

	"gorm.io/gorm"
)

type EventType string

const (
	EventOrderPendingPayment EventType = "order.pending_payment"
	EventOrderConfirmed      EventType = "order.confirmed"
	EventOrderPaymentFailed  EventType = "order.payment_failed"
	EventOrderCancelled      EventType = "order.cancelled"
	EventOrderExpired        EventType = "order.expired"
)

var ErrUnsupportedOrderStatus = errors.New("unsupported order notification status")

func EventTypeForOrderStatus(status string) (EventType, error) {
	switch status {
	case "pending_payment":
		return EventOrderPendingPayment, nil
	case "confirmed":
		return EventOrderConfirmed, nil
	case "payment_failed":
		return EventOrderPaymentFailed, nil
	case "cancelled":
		return EventOrderCancelled, nil
	case "expired":
		return EventOrderExpired, nil
	default:
		return "", ErrUnsupportedOrderStatus
	}
}

func InsertOrderStatusEvent(tx *gorm.DB, orderID, userID, status string) error {
	if tx == nil {
		return errors.New("insert order event requires a transaction")
	}
	eventType, err := EventTypeForOrderStatus(status)
	if err != nil {
		return fmt.Errorf("map order status to event: %w", err)
	}
	var eventID string
	if err := tx.Raw(`
		WITH event_time AS (SELECT gen_random_uuid() AS event_id, clock_timestamp() AS occurred_at)
		INSERT INTO outbox_events (event_id, aggregate_type, aggregate_id, event_type, payload, occurred_at, next_attempt_at)
		SELECT event_time.event_id, 'order', ?, ?,
			jsonb_build_object(
				'event_id', event_time.event_id,
				'event_type', ?,
				'order_id', ?,
				'user_id', ?,
				'occurred_at', event_time.occurred_at,
				'schema_version', 1
			), event_time.occurred_at, event_time.occurred_at
		FROM event_time
		RETURNING event_id`, orderID, string(eventType), string(eventType), orderID, userID).Scan(&eventID).Error; err != nil {
		return fmt.Errorf("insert order notification outbox event: %w", err)
	}
	if eventID == "" {
		return errors.New("insert order notification outbox event returned no event ID")
	}
	return nil
}
