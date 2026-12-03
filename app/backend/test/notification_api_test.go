package backend_test

import (
	"context"
	"net/http"
	"testing"

	"cloudian/cloudian-scale/internal/httpserver"
	"cloudian/cloudian-scale/internal/module/auth"
	notifymodule "cloudian/cloudian-scale/internal/module/notification"
	"cloudian/cloudian-scale/internal/notification"
	"github.com/gin-gonic/gin"
	amqp "github.com/rabbitmq/amqp091-go"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

func notificationAPINewRouter(t *testing.T, database *gorm.DB) http.Handler {
	t.Helper()
	gin.SetMode(gin.TestMode)
	authService, err := auth.NewService(database, bcrypt.MinCost)
	if err != nil {
		t.Fatalf("create auth service: %v", err)
	}
	notificationService, err := notifymodule.NewService(database)
	if err != nil {
		t.Fatalf("create notification service: %v", err)
	}
	return httpserver.NewRouter(httpserver.Dependencies{
		Database: databasePingerStub{}, AuthService: authService,
		NotificationService: notificationService, SecureCookies: true,
	})
}

func TestNotificationInboxIsPrivatePaginatedAndReadIsIdempotent(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	router := notificationAPINewRouter(t, database)
	owner := cartNewCustomer(t, router, database, "notification-api-owner")
	other := cartNewCustomer(t, router, database, "notification-api-other")
	empty := cartNewCustomer(t, router, database, "notification-api-empty")
	ownerOrder := notificationAPICreateOrder(t, database, owner.ID)
	otherOrder := notificationAPICreateOrder(t, database, other.ID)
	for _, eventType := range []string{"pending_payment", "confirmed", "cancelled"} {
		notificationAPIAddEvent(t, database, ownerOrder, owner.ID, eventType)
	}
	otherNotificationID := notificationAPIAddEvent(t, database, otherOrder, other.ID, "pending_payment")

	unauthenticated := newTestClient(router).send(t, http.MethodGet, "/api/notifications", nil)
	if unauthenticated.Code != http.StatusUnauthorized {
		t.Fatalf("unauthenticated list status = %d; want 401", unauthenticated.Code)
	}
	firstResponse := owner.send(t, http.MethodGet, "/api/notifications?limit=1", nil)
	if firstResponse.Code != http.StatusOK {
		t.Fatalf("first notification page status = %d; body = %s", firstResponse.Code, firstResponse.Body.String())
	}
	first := decodeJSON[notifymodule.NotificationPage](t, firstResponse)
	if len(first.Items) != 1 || first.NextCursor == nil {
		t.Fatalf("first page = %+v; want one item and next cursor", first)
	}
	firstID := first.Items[0].ID
	secondResponse := owner.send(t, http.MethodGet, "/api/notifications?limit=1&cursor="+*first.NextCursor, nil)
	if secondResponse.Code != http.StatusOK {
		t.Fatalf("second notification page status = %d; body = %s", secondResponse.Code, secondResponse.Body.String())
	}
	second := decodeJSON[notifymodule.NotificationPage](t, secondResponse)
	if len(second.Items) != 1 || second.Items[0].ID == firstID || second.NextCursor == nil {
		t.Fatalf("second page = %+v; want a distinct owner notification", second)
	}
	if first.Items[0].OccurredAt.Before(second.Items[0].OccurredAt) {
		t.Fatalf("notifications are not newest first: first=%s second=%s", first.Items[0].OccurredAt, second.Items[0].OccurredAt)
	}
	thirdResponse := owner.send(t, http.MethodGet, "/api/notifications?limit=1&cursor="+*second.NextCursor, nil)
	if thirdResponse.Code != http.StatusOK {
		t.Fatalf("third notification page status = %d; body = %s", thirdResponse.Code, thirdResponse.Body.String())
	}
	third := decodeJSON[notifymodule.NotificationPage](t, thirdResponse)
	if len(third.Items) != 1 || third.NextCursor != nil {
		t.Fatalf("third page = %+v; want final single item", third)
	}
	allIDs := map[string]bool{firstID: true, second.Items[0].ID: true, third.Items[0].ID: true}
	if len(allIDs) != 3 {
		t.Fatalf("owner pages contain duplicate notification IDs: %v", allIDs)
	}
	otherPage := decodeJSON[notifymodule.NotificationPage](t, other.send(t, http.MethodGet, "/api/notifications", nil))
	if len(otherPage.Items) != 1 || otherPage.Items[0].ID != otherNotificationID {
		t.Fatalf("other user page = %+v; want only their own notification", otherPage)
	}
	foreignCursorResponse := other.send(t, http.MethodGet, "/api/notifications?limit=1&cursor="+*first.NextCursor, nil)
	if foreignCursorResponse.Code != http.StatusOK {
		t.Errorf("foreign cursor status = %d; want owner-scoped 200", foreignCursorResponse.Code)
	} else {
		foreignCursorPage := decodeJSON[notifymodule.NotificationPage](t, foreignCursorResponse)
		if len(foreignCursorPage.Items) > 1 || (len(foreignCursorPage.Items) == 1 && foreignCursorPage.Items[0].ID != otherNotificationID) {
			t.Errorf("foreign cursor exposed another user's items: %+v", foreignCursorPage)
		}
	}
	emptyPage := decodeJSON[notifymodule.NotificationPage](t, empty.send(t, http.MethodGet, "/api/notifications", nil))
	if emptyPage.Items == nil || len(emptyPage.Items) != 0 || emptyPage.NextCursor != nil {
		t.Errorf("empty notification page = %+v; want empty list and null cursor", emptyPage)
	}
	for _, test := range []struct {
		path string
		want int
	}{
		{"/api/notifications?cursor=not-a-cursor", http.StatusUnprocessableEntity},
		{"/api/notifications?limit=101", http.StatusUnprocessableEntity},
	} {
		if response := owner.send(t, http.MethodGet, test.path, nil); response.Code != test.want {
			t.Errorf("GET %s status = %d; want %d", test.path, response.Code, test.want)
		}
	}
	readPath := "/api/notifications/" + firstID + "/read"
	if response := owner.send(t, http.MethodPost, readPath, nil); response.Code != http.StatusForbidden {
		t.Fatalf("read without CSRF status = %d; want 403", response.Code)
	}
	if response := other.send(t, http.MethodPost, readPath, nil, other.csrfHeader()...); response.Code != http.StatusNotFound {
		t.Fatalf("foreign read status = %d; want same 404 as unknown ID", response.Code)
	}
	if response := owner.send(t, http.MethodPost, "/api/notifications/not-a-uuid/read", nil, owner.csrfHeader()...); response.Code != http.StatusNotFound {
		t.Fatalf("malformed notification ID status = %d; want 404", response.Code)
	}
	for attempt := 1; attempt <= 2; attempt++ {
		if response := owner.send(t, http.MethodPost, readPath, nil, owner.csrfHeader()...); response.Code != http.StatusNoContent {
			t.Fatalf("owner read attempt %d status = %d; want 204", attempt, response.Code)
		}
	}
	var read bool
	if err := database.Raw(`SELECT read_at IS NOT NULL FROM notifications WHERE id = ?`, firstID).Scan(&read).Error; err != nil {
		t.Fatalf("read notification state: %v", err)
	}
	if !read {
		t.Fatal("notification remains unread after successful read mutation")
	}
}

func notificationAPICreateOrder(t *testing.T, database *gorm.DB, userID string) string {
	t.Helper()
	skuID := cartSeedSKU(t, database, cartSKUOptions{OnHand: 10})
	return lifecycleSeedPendingOrder(t, database, userID, 300,
		lifecycleLine{SKUID: skuID, Quantity: 1, UnitPrice: 1})
}

func notificationAPIAddEvent(t *testing.T, database *gorm.DB, orderID, userID, status string) string {
	t.Helper()
	if err := database.Transaction(func(tx *gorm.DB) error {
		return notification.InsertOrderStatusEvent(tx, orderID, userID, status)
	}); err != nil {
		t.Fatalf("insert notification event: %v", err)
	}
	var eventRow struct {
		EventID string `gorm:"column:event_id"`
		Payload []byte `gorm:"column:payload"`
	}
	if err := database.Raw(`SELECT event_id::text, payload FROM outbox_events WHERE aggregate_id = ? ORDER BY occurred_at DESC LIMIT 1`, orderID).Scan(&eventRow).Error; err != nil {
		t.Fatalf("read notification event: %v", err)
	}
	consumer, err := notification.NewConsumer(database, nil)
	if err != nil {
		t.Fatalf("create notification processor: %v", err)
	}
	if err := consumer.Process(context.Background(), amqp.Delivery{Body: eventRow.Payload}); err != nil {
		t.Fatalf("insert notification from event: %v", err)
	}
	var notificationID string
	if err := database.Raw(`SELECT id::text FROM notifications WHERE event_id = ?`, eventRow.EventID).Scan(&notificationID).Error; err != nil {
		t.Fatalf("read notification ID: %v", err)
	}
	return notificationID
}
