package backend_test

import (
	"context"
	"testing"
	"time"

	"cloudian/cloudian-scale/internal/module/order"
	"cloudian/cloudian-scale/internal/notification"
	"gorm.io/gorm"
)

func TestOutboxPublisherClaimsWithLeaseAndRetriesUntilConfirmed(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	fixture := newLifecycleFixture(t, database, 300)
	if err := database.Transaction(func(tx *gorm.DB) error {
		return notification.InsertOrderStatusEvent(tx, fixture.orderID, fixture.userID, string(order.StatusPendingPayment))
	}); err != nil {
		t.Fatalf("insert outbox event: %v", err)
	}

	store, err := notification.NewOutboxStore(database)
	if err != nil {
		t.Fatalf("create outbox store: %v", err)
	}
	ctx := context.Background()
	claimed, err := store.Claim(ctx, 1)
	if err != nil || len(claimed) != 1 {
		t.Fatalf("first claim = %d events, %v; want one event", len(claimed), err)
	}
	first := claimed[0]
	if first.Attempts != 1 || first.LeaseToken == "" || len(first.Payload) == 0 || first.EventID == "" {
		t.Fatalf("first claim = %+v; want payload and a first lease", first)
	}
	if remaining := time.Until(first.LeaseUntil); remaining < 110*time.Second || remaining > 2*time.Minute {
		t.Fatalf("lease remaining = %s; want about two minutes", remaining)
	}
	if another, err := store.Claim(ctx, 1); err != nil || len(another) != 0 {
		t.Fatalf("concurrent claim = %d events, %v; want no leased event", len(another), err)
	}

	if err := store.Retry(ctx, first); err != nil {
		t.Fatalf("schedule retry: %v", err)
	}
	var retry struct {
		Attempts     int        `gorm:"column:attempts"`
		NextAttempt  time.Time  `gorm:"column:next_attempt_at"`
		LeaseToken   *string    `gorm:"column:lease_token"`
		LeaseExpires *time.Time `gorm:"column:lease_until"`
	}
	if err := database.Raw(`SELECT attempts, next_attempt_at, lease_token, lease_until
		FROM outbox_events WHERE event_id = ?`, first.EventID).Scan(&retry).Error; err != nil {
		t.Fatalf("read retry state: %v", err)
	}
	if retry.Attempts != 1 || retry.LeaseToken != nil || retry.LeaseExpires != nil ||
		time.Until(retry.NextAttempt) < 900*time.Millisecond {
		t.Fatalf("retry state = %+v; want one-second backoff and released lease", retry)
	}
	if deferred, err := store.Claim(ctx, 1); err != nil || len(deferred) != 0 {
		t.Fatalf("claim before retry delay = %d events, %v; want none", len(deferred), err)
	}

	if err := database.Exec(`UPDATE outbox_events SET next_attempt_at = clock_timestamp() WHERE event_id = ?`, first.EventID).Error; err != nil {
		t.Fatalf("make event due for retry: %v", err)
	}
	retried, err := store.Claim(ctx, 1)
	if err != nil || len(retried) != 1 {
		t.Fatalf("retry claim = %d events, %v; want one event", len(retried), err)
	}
	second := retried[0]
	if second.Attempts != 2 || second.LeaseToken == first.LeaseToken {
		t.Fatalf("retry claim = %+v; want attempt two with a new lease", second)
	}
	if published, err := store.MarkPublished(ctx, second, first.LeaseToken); err != nil || published {
		t.Fatalf("mark with stale lease = %t, %v; want false", published, err)
	}
	if published, err := store.MarkPublished(ctx, second, second.LeaseToken); err != nil || !published {
		t.Fatalf("mark confirmed event = %t, %v; want true", published, err)
	}
	var publishedAt *time.Time
	if err := database.Raw(`SELECT published_at FROM outbox_events WHERE event_id = ?`, first.EventID).Scan(&publishedAt).Error; err != nil {
		t.Fatalf("read published_at: %v", err)
	}
	if publishedAt == nil {
		t.Fatal("published_at is NULL after matching lease completed")
	}
}
