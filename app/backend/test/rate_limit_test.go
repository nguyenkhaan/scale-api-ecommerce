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
	"cloudian/cloudian-scale/internal/ratelimit"

	"github.com/alicebob/miniredis/v2"
	"github.com/go-redis/redis_rate/v10"
	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/bcrypt"
)

// TEST-23: a checkout refused by the rate limit reserves nothing and leaves no idempotency record, so retrying it with
// the same key later creates exactly one order, and replaying that key returns the same order.
func TestRateLimitedCheckoutHoldsNothingAndTheSameKeyRetryIsSafe(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	server := miniredis.RunT(t)
	start := time.Now()
	server.SetTime(start)
	client := redis.NewClient(&redis.Options{Addr: server.Addr(), MaxRetries: -1})
	t.Cleanup(func() { _ = client.Close() })
	oncePerMinute := redis_rate.PerMinute(1)
	limiter := ratelimit.New(client, ratelimit.Config{Enabled: true, Instances: 1, Groups: map[ratelimit.Group]ratelimit.Rules{
		ratelimit.GroupCheckout: {Subject: &oncePerMinute},
	}})
	authService, err := auth.NewService(database, bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	cartService, err := cart.NewService(database)
	if err != nil {
		t.Fatal(err)
	}
	queries, err := order.NewOrderQueries(database)
	if err != nil {
		t.Fatal(err)
	}
	router := httpserver.NewRouter(httpserver.Dependencies{
		Database: databasePingerStub{}, AuthService: authService, CartService: cartService, OrderQueries: queries,
		CheckoutService: checkoutNewService(t, database), SecureCookies: true, RateLimiter: limiter,
	})
	customer := cartNewCustomer(t, router, database, "rate-limited")
	firstSKU, secondSKU := cartSeedSKU(t, database, cartSKUOptions{OnHand: 5}), cartSeedSKU(t, database, cartSKUOptions{OnHand: 5})
	firstLine, secondLine := cartAdd(t, customer.testClient, firstSKU, 1), cartAdd(t, customer.testClient, secondSKU, 1)
	first := checkoutRequestFromPreview(checkoutPreviewRequest(t, customer.testClient, firstLine))
	second := checkoutRequestFromPreview(checkoutPreviewRequest(t, customer.testClient, secondLine))
	place := func(key string, body order.PlaceOrderRequest) (int, string, string) {
		response := customer.send(t, http.MethodPost, "/api/orders", body, append(customer.csrfHeader(), "Idempotency-Key", key)...)
		var id string
		if response.Code == http.StatusCreated {
			id = decodeJSON[order.OrderResponse](t, response).ID
		}
		return response.Code, id, response.Header().Get("Retry-After")
	}

	if code, _, _ := place("limit-first", first); code != http.StatusCreated {
		t.Fatalf("first checkout = %d", code)
	}
	limited := customer.send(t, http.MethodPost, "/api/orders", second, append(customer.csrfHeader(), "Idempotency-Key", "limit-second")...)
	if limited.Code != http.StatusTooManyRequests || limited.Header().Get("Retry-After") == "" ||
		decodeJSON[problem.Problem](t, limited).Code != problem.CodeRateLimited {
		t.Fatalf("second checkout = %d %s, want 429 RATE_LIMITED with Retry-After", limited.Code, limited.Body.String())
	}
	if reserved := orderAPIReserved(t, database, secondSKU); reserved != 0 {
		t.Fatalf("a rejected checkout reserved %d", reserved)
	}
	if count := cartCount(t, database, `SELECT count(*) FROM orders`); count != 1 {
		t.Fatalf("orders after rejection = %d, want 1", count)
	}

	server.SetTime(start.Add(61 * time.Second))
	code, orderID, _ := place("limit-second", second)
	if code != http.StatusCreated {
		t.Fatalf("retry with the same key after the window = %d", code)
	}
	server.SetTime(start.Add(122 * time.Second))
	if replayCode, replayID, _ := place("limit-second", second); replayCode != http.StatusCreated || replayID != orderID {
		t.Fatalf("replay = %d %s, want the same order %s", replayCode, replayID, orderID)
	}
	if count := cartCount(t, database, `SELECT count(*) FROM orders`); count != 2 {
		t.Fatalf("orders = %d, want one per key", count)
	}
}
