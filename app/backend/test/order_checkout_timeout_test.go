package backend_test

import (
	"net/http"
	"testing"
	"time"

	"cloudian/cloudian-scale/internal/httpserver"
	"cloudian/cloudian-scale/internal/httpserver/problem"
	"cloudian/cloudian-scale/internal/module/auth"
	"cloudian/cloudian-scale/internal/module/cart"
	"cloudian/cloudian-scale/internal/module/order"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

func TestCheckoutInventoryLockTimeoutReturnsServiceUnavailableAndRecoversOnRetry(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	authService, err := auth.NewService(database, bcrypt.MinCost)
	if err != nil {
		t.Fatalf("create auth service: %v", err)
	}
	cartService, err := cart.NewService(database)
	if err != nil {
		t.Fatalf("create cart service: %v", err)
	}
	checkoutService := checkoutNewService(t, database).WithTimeouts(order.CheckoutTimeouts{
		IdempotencyLockTimeout: 500 * time.Millisecond,
		LockTimeout:            150 * time.Millisecond,
		StatementTimeout:       2 * time.Second,
	})
	router := httpserver.NewRouter(httpserver.Dependencies{
		Database:        databasePingerStub{},
		AuthService:     authService,
		CartService:     cartService,
		CheckoutService: checkoutService,
		SecureCookies:   true,
	})

	skuID := cartSeedSKU(t, database, cartSKUOptions{OnHand: 5})
	customer := cartNewCustomer(t, router, database, "lock-timeout")
	item := cartAdd(t, customer.testClient, skuID, 2)
	preview := checkoutPreviewRequest(t, customer.testClient, item)
	request := checkoutRequestFromPreview(preview)
	idempotencyKey := "lock-timeout-retry-key-0001"

	// Hold an exclusive row lock on the inventory row in a separate transaction.
	locked := make(chan struct{})
	release := make(chan struct{})
	done := make(chan error, 1)
	go func() {
		done <- database.Transaction(func(tx *gorm.DB) error {
			var lockedSKU string
			if err := tx.Raw(`SELECT sku_id FROM inventories WHERE sku_id = ? FOR UPDATE`, skuID).Scan(&lockedSKU).Error; err != nil {
				return err
			}
			close(locked)
			<-release
			return nil
		})
	}()
	<-locked

	start := time.Now()
	headers := append(customer.csrfHeader(), "Idempotency-Key", idempotencyKey)
	response := customer.send(t, http.MethodPost, "/api/orders", request, headers...)
	elapsed := time.Since(start)

	close(release)
	if err := <-done; err != nil {
		t.Fatalf("locker transaction failed: %v", err)
	}

	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503 SERVICE_UNAVAILABLE; body = %s", response.Code, response.Body.String())
	}
	if elapsed > 2*time.Second {
		t.Fatalf("checkout waited %s, expected fail-fast near 150ms lock_timeout", elapsed)
	}
	if got := response.Header().Get("Retry-After"); got != "1" {
		t.Fatalf("Retry-After = %q, want 1", got)
	}
	body := decodeJSON[problem.Problem](t, response)
	if body.Code != problem.CodeServiceUnavailable {
		t.Fatalf("problem code = %q, want %q (must not be misclassified as IDEMPOTENCY_IN_PROGRESS)", body.Code, problem.CodeServiceUnavailable)
	}

	// Verify complete rollback: no orders, no reservations, no committed idempotency record.
	if count := cartCount(t, database, `SELECT COUNT(*) FROM orders`); count != 0 {
		t.Fatalf("orders count = %d, want 0", count)
	}
	if count := cartCount(t, database, `SELECT COUNT(*) FROM idempotency_records WHERE idempotency_key = ?`, idempotencyKey); count != 0 {
		t.Fatalf("idempotency_records count = %d, want 0 after lock timeout rollback", count)
	}
	lifecycleRequireInvariants(t, database)

	// Retrying with the exact same Idempotency-Key after the lock clears must succeed cleanly.
	retryResponse := customer.send(t, http.MethodPost, "/api/orders", request, headers...)
	if retryResponse.Code != http.StatusCreated {
		t.Fatalf("retry status = %d, want 201; body = %s", retryResponse.Code, retryResponse.Body.String())
	}
	lifecycleRequireInvariants(t, database)
}
