package backend_test

import (
	"encoding/json"
	"errors"
	"net/http"
	"testing"

	"cloudian/cloudian-scale/internal/module/order"
	"gorm.io/gorm"
)

func TestCheckoutPersistsPendingOrderEventOnce(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	router := cartNewRouter(t, database)
	customer := cartNewCustomer(t, router, database, "notification-checkout")
	sku := cartSeedSKU(t, database, cartSKUOptions{OnHand: 5})
	line := cartAdd(t, customer.testClient, sku, 1)
	request := checkoutRequestFromPreview(checkoutPreviewRequest(t, customer.testClient, line))
	service := checkoutNewService(t, database)

	created, err := checkoutPlaceOrder(t, service, customer.ID, "notification-checkout-01", request)
	if err != nil || created.Status != http.StatusCreated {
		t.Fatalf("place order = status %d, err %v; want 201", created.Status, err)
	}
	var orderResponse order.OrderResponse
	if err := json.Unmarshal(created.Body, &orderResponse); err != nil {
		t.Fatalf("decode order response: %v", err)
	}

	var event struct {
		EventID       string `gorm:"column:event_id"`
		AggregateType string `gorm:"column:aggregate_type"`
		AggregateID   string `gorm:"column:aggregate_id"`
		EventType     string `gorm:"column:event_type"`
		Payload       []byte `gorm:"column:payload"`
	}
	if err := database.Raw(`SELECT event_id, aggregate_type, aggregate_id, event_type, payload
		FROM outbox_events WHERE aggregate_id = ?`, orderResponse.ID).Scan(&event).Error; err != nil {
		t.Fatalf("read checkout outbox event: %v", err)
	}
	var payload struct {
		EventID       string `json:"event_id"`
		EventType     string `json:"event_type"`
		OrderID       string `json:"order_id"`
		UserID        string `json:"user_id"`
		SchemaVersion int    `json:"schema_version"`
	}
	if err := json.Unmarshal(event.Payload, &payload); err != nil {
		t.Fatalf("decode outbox payload: %v", err)
	}
	if event.EventID == "" || event.EventID != payload.EventID || event.AggregateType != "order" ||
		event.AggregateID != orderResponse.ID || event.EventType != "order.pending_payment" ||
		payload.EventType != event.EventType || payload.OrderID != orderResponse.ID ||
		payload.UserID != customer.ID || payload.SchemaVersion != 1 {
		t.Fatalf("outbox row/payload mismatch: row=%+v payload=%+v", event, payload)
	}

	if replayed, err := checkoutPlaceOrder(t, service, customer.ID, "notification-checkout-01", request); err != nil || !replayed.Replayed {
		t.Fatalf("same-key checkout replay = %+v, %v; want replay", replayed, err)
	}
	var eventCount int64
	if err := database.Raw(`SELECT count(*) FROM outbox_events WHERE aggregate_id = ?`, orderResponse.ID).Scan(&eventCount).Error; err != nil {
		t.Fatalf("count checkout events: %v", err)
	}
	if eventCount != 1 {
		t.Fatalf("checkout outbox events = %d, want 1 after replay", eventCount)
	}
}

func TestFinishPersistsOnlyCommittedAppliedTransitionEvent(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	fixture := newLifecycleFixture(t, database, 300)
	rollback := errors.New("test rollback")
	err := database.Transaction(func(tx *gorm.DB) error {
		transition, err := order.Finish(tx, fixture.orderID, order.OutcomeConfirmed)
		if err != nil {
			return err
		}
		if !transition.Applied {
			t.Fatal("Finish() did not apply transition before rollback")
		}
		return rollback
	})
	if !errors.Is(err, rollback) {
		t.Fatalf("rollback transaction error = %v, want test rollback", err)
	}
	if status := fixture.orderStatus(t); status != order.StatusPendingPayment {
		t.Fatalf("order status after rollback = %q, want pending_payment", status)
	}
	var eventCount int64
	if err := database.Raw(`SELECT count(*) FROM outbox_events WHERE aggregate_id = ?`, fixture.orderID).Scan(&eventCount).Error; err != nil {
		t.Fatalf("count rolled-back events: %v", err)
	}
	if eventCount != 0 {
		t.Fatalf("outbox events after rollback = %d, want 0", eventCount)
	}

	transition, err := fixture.finish(t, order.OutcomeConfirmed)
	if err != nil || !transition.Applied || transition.Status != string(order.OutcomeConfirmed) {
		t.Fatalf("Finish() = %+v, %v; want applied confirmation", transition, err)
	}
	if transition, err = fixture.finish(t, order.OutcomeConfirmed); err != nil || transition.Applied {
		t.Fatalf("repeated Finish() = %+v, %v; want no-op", transition, err)
	}
	var confirmedEvents int64
	if err := database.Raw(`SELECT count(*) FROM outbox_events
		WHERE aggregate_id = ? AND event_type = 'order.confirmed'`, fixture.orderID).Scan(&confirmedEvents).Error; err != nil {
		t.Fatalf("count confirmed events: %v", err)
	}
	if confirmedEvents != 1 {
		t.Fatalf("confirmed outbox events = %d, want 1", confirmedEvents)
	}
}
