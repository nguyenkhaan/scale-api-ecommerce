package ratelimit

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/alicebob/miniredis/v2"
	"github.com/gin-gonic/gin"
	"github.com/go-redis/redis_rate/v10"
	"github.com/redis/go-redis/v9"
)

func newEngine(t *testing.T, server *miniredis.Miniredis, cfg Config) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	client := redis.NewClient(&redis.Options{Addr: server.Addr(), MaxRetries: -1})
	t.Cleanup(func() { _ = client.Close() })
	engine := gin.New()
	engine.Use(New(client, cfg).Middleware())
	engine.GET("/api/products", func(c *gin.Context) { c.Status(http.StatusOK) })
	engine.GET("/api/unlimited", func(c *gin.Context) { c.Status(http.StatusOK) })
	return engine
}

func get(engine http.Handler, path string) *httptest.ResponseRecorder {
	response := httptest.NewRecorder()
	engine.ServeHTTP(response, httptest.NewRequest(http.MethodGet, path, nil))
	return response
}

func catalogTotal(rate, instances int) Config {
	limit := redis_rate.PerMinute(rate)
	return Config{Enabled: true, Instances: instances, Groups: map[Group]Rules{GroupCatalog: {Total: &limit}}}
}

func TestTotalBudgetIsSharedByEveryInstance(t *testing.T) {
	server := miniredis.RunT(t)
	first, second := newEngine(t, server, catalogTotal(3, 2)), newEngine(t, server, catalogTotal(3, 2))
	allowed := 0
	for i := 0; i < 6; i++ {
		engine := first
		if i%2 == 1 {
			engine = second
		}
		response := get(engine, "/api/products")
		switch response.Code {
		case http.StatusOK:
			allowed++
		case http.StatusTooManyRequests:
			if response.Header().Get("Retry-After") == "" {
				t.Fatalf("429 without Retry-After")
			}
		default:
			t.Fatalf("status = %d", response.Code)
		}
	}
	if allowed != 3 {
		t.Fatalf("two instances allowed %d requests, want the shared budget of 3", allowed)
	}
}

func TestRedisOutageFallsBackToEachInstancesShare(t *testing.T) {
	server := miniredis.RunT(t)
	engine := newEngine(t, server, catalogTotal(4, 2))
	server.Close()
	codes := []int{}
	for i := 0; i < 4; i++ {
		codes = append(codes, get(engine, "/api/products").Code)
	}
	want := []int{http.StatusOK, http.StatusOK, http.StatusTooManyRequests, http.StatusTooManyRequests}
	for i := range want {
		if codes[i] != want[i] {
			t.Fatalf("codes = %v, want %v: one of 2 instances keeps half of the budget of 4", codes, want)
		}
	}
}

func TestUnlistedRoutesAreNotLimited(t *testing.T) {
	engine := newEngine(t, miniredis.RunT(t), catalogTotal(1, 1))
	for i := 0; i < 3; i++ {
		if code := get(engine, "/api/unlimited").Code; code != http.StatusOK {
			t.Fatalf("unlisted route status = %d", code)
		}
	}
}

func TestRouteGroupsAndUnlimitedCallbacks(t *testing.T) {
	if group, limited := routes[http.MethodPost+" /api/payment-callbacks/simulator"]; limited {
		t.Fatalf("gateway callbacks are limited in group %q; a 429 would drop a confirmed payment", group)
	}
	cases := map[string]Group{
		http.MethodPost + " /api/payment-simulator/events": GroupPayment,
		http.MethodPost + " /api/orders":                   GroupCheckout,
		http.MethodPost + " /api/checkout/preview":         GroupCart,
		http.MethodPost + " /api/auth/login":               GroupAuth,
		http.MethodGet + " /api/flash-sales/:flashSaleId":  GroupCatalog,
	}
	for route, want := range cases {
		if got := routes[route]; got != want {
			t.Errorf("%s is in group %q, want %q", route, got, want)
		}
	}
}

func TestLoadConfigParsesRatesBurstsAndOff(t *testing.T) {
	t.Setenv("RATE_LIMIT_ENABLED", "true")
	t.Setenv("API_INSTANCES", "2")
	t.Setenv("RATE_LIMIT_CHECKOUT_TOTAL", "200/s:400")
	t.Setenv("RATE_LIMIT_CHECKOUT_SUBJECT", "off")
	t.Setenv("RATE_LIMIT_CATALOG_SUBJECT", "50/m")
	cfg, err := LoadConfig()
	if err != nil {
		t.Fatal(err)
	}
	checkout := cfg.Groups[GroupCheckout]
	if cfg.Instances != 2 || checkout.Subject != nil || checkout.Total == nil || checkout.Total.Rate != 200 || checkout.Total.Burst != 400 {
		t.Fatalf("checkout rules = %+v (instances %d)", checkout, cfg.Instances)
	}
	if catalog := cfg.Groups[GroupCatalog]; catalog.Subject == nil || catalog.Subject.Rate != 50 {
		t.Fatalf("catalog rules = %+v", catalog)
	}
	t.Setenv("RATE_LIMIT_CART_SUBJECT", "10/hour")
	if _, err := LoadConfig(); err == nil {
		t.Fatal("an unknown period must be rejected")
	}
}

// A forged session cookie must not mint a fresh budget on routes open to anonymous callers.
func TestForgedSessionCookiesShareTheCallersIPBudget(t *testing.T) {
	gin.SetMode(gin.TestMode)
	server := miniredis.RunT(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr(), MaxRetries: -1})
	t.Cleanup(func() { _ = client.Close() })
	twice := redis_rate.PerMinute(2)
	engine := gin.New()
	engine.Use(New(client, Config{Enabled: true, Instances: 1, Groups: map[Group]Rules{GroupAuth: {Subject: &twice}}}).Middleware())
	engine.POST("/api/auth/login", func(c *gin.Context) { c.Status(http.StatusOK) })
	codes := []int{}
	for i := 0; i < 3; i++ {
		request := httptest.NewRequest(http.MethodPost, "/api/auth/login", nil)
		request.AddCookie(&http.Cookie{Name: "salescale_session", Value: fmt.Sprintf("forged-%d", i)})
		response := httptest.NewRecorder()
		engine.ServeHTTP(response, request)
		codes = append(codes, response.Code)
	}
	if codes[2] != http.StatusTooManyRequests {
		t.Fatalf("codes = %v, want the third login from one IP limited whatever cookie it sends", codes)
	}
}
