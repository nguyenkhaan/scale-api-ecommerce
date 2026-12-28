package cache

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"sync"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
)

// With Redis down, reads go to the handler (PostgreSQL) only while the per-instance budget has room; the next one is
// refused with 503 and Retry-After instead of queueing on the database.
func TestBypassBudgetRefusesReadsBeyondItWhileRedisIsDown(t *testing.T) {
	gin.SetMode(gin.TestMode)
	server := miniredis.RunT(t)
	client := redis.NewClient(&redis.Options{Addr: server.Addr(), MaxRetries: -1})
	t.Cleanup(func() { _ = client.Close() })
	catalog := NewCatalogCache(client, nil, Config{CatalogTTL: time.Minute, FlashSaleTTL: time.Second, FallbackConcurrency: 1})
	server.Close()

	release := make(chan struct{})
	entered := make(chan struct{})
	engine := gin.New()
	engine.Use(catalog.Reads())
	engine.GET("/api/categories", func(c *gin.Context) {
		entered <- struct{}{}
		<-release
		c.JSON(http.StatusOK, gin.H{"items": []string{}})
	})

	var held *httptest.ResponseRecorder
	var wait sync.WaitGroup
	wait.Add(1)
	go func() {
		defer wait.Done()
		held = httptest.NewRecorder()
		engine.ServeHTTP(held, httptest.NewRequest(http.MethodGet, "/api/categories", nil))
	}()
	<-entered // the only budget slot is taken by a read still running against the database

	refused := httptest.NewRecorder()
	engine.ServeHTTP(refused, httptest.NewRequest(http.MethodGet, "/api/categories", nil))
	close(release)
	wait.Wait()

	if held.Code != http.StatusOK || held.Header().Get("X-Cache") != "BYPASS" {
		t.Fatalf("read within budget = %d X-Cache %q, want 200 BYPASS", held.Code, held.Header().Get("X-Cache"))
	}
	if refused.Code != http.StatusServiceUnavailable || refused.Header().Get("Retry-After") != "1" {
		t.Fatalf("read beyond budget = %d Retry-After %q, want 503 with Retry-After", refused.Code, refused.Header().Get("Retry-After"))
	}
}

func TestOnlyPublicGetRoutesAreCached(t *testing.T) {
	catalog := NewCatalogCache(nil, nil, Config{CatalogTTL: time.Minute, FlashSaleTTL: 5 * time.Second, FallbackConcurrency: 1})
	for _, route := range []string{"/api/cart", "/api/orders", "/api/admin/products", "/api/auth/me"} {
		if _, cached := catalog.routes[route]; cached {
			t.Errorf("%s must never be cached", route)
		}
	}
	if catalog.routes["/api/flash-sales"].ttl != 5*time.Second || catalog.routes["/api/products/:productId"].ttl != time.Minute {
		t.Fatalf("routes = %v", catalog.routes)
	}
}

func newReadEngine(t *testing.T, server *miniredis.Miniredis) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	client := redis.NewClient(&redis.Options{Addr: server.Addr(), MaxRetries: -1})
	t.Cleanup(func() { _ = client.Close() })
	catalog := NewCatalogCache(client, nil, Config{CatalogTTL: time.Minute, FlashSaleTTL: time.Second, FallbackConcurrency: 4})
	catalog.secondsToBoundary = func(context.Context) (*float64, error) { return nil, nil } // no sale scheduled
	engine := gin.New()
	engine.Use(catalog.Reads())
	engine.GET("/api/categories", func(c *gin.Context) { c.JSON(http.StatusOK, gin.H{"items": []string{}}) })
	return engine
}

func readCategories(engine http.Handler, request *http.Request) string {
	response := httptest.NewRecorder()
	engine.ServeHTTP(response, request)
	return response.Header().Get("X-Cache")
}

// The breaker opens for one cooldown after a Redis error and closes again under steady traffic once Redis is back.
func TestBreakerClosesWhenRedisRecoversUnderTraffic(t *testing.T) {
	server := miniredis.RunT(t)
	engine := newReadEngine(t, server)
	server.Close()
	if got := readCategories(engine, httptest.NewRequest(http.MethodGet, "/api/categories", nil)); got != "BYPASS" {
		t.Fatalf("read with Redis down = %q, want BYPASS", got)
	}
	if err := server.Restart(); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		if readCategories(engine, httptest.NewRequest(http.MethodGet, "/api/categories", nil)) == "MISS" {
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatal("reads every 100 ms kept bypassing Redis after it recovered")
}

// A visitor who leaves mid-request is not a Redis failure: the next read still uses the cache.
func TestCancelledRequestDoesNotOpenTheBreaker(t *testing.T) {
	engine := newReadEngine(t, miniredis.RunT(t))
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	readCategories(engine, httptest.NewRequest(http.MethodGet, "/api/categories", nil).WithContext(ctx))
	if got := readCategories(engine, httptest.NewRequest(http.MethodGet, "/api/categories", nil)); got != "MISS" && got != "HIT" {
		t.Fatalf("read after a cancelled one = %q, want MISS or HIT (breaker closed)", got)
	}
}

func TestKeyIgnoresParametersTheHandlerDoesNotRead(t *testing.T) {
	allowed := []string{"category_id", "cursor", "limit", "query"}
	plain := canonicalQuery(url.Values{"limit": {"20"}, "query": {"áo"}}, allowed)
	noisy := canonicalQuery(url.Values{"query": {"áo"}, "limit": {"20"}, "x": {"random"}}, allowed)
	if plain != noisy || plain != "limit=20&query=%C3%A1o" {
		t.Fatalf("keys %q and %q, want one key without unknown parameters", plain, noisy)
	}
}
