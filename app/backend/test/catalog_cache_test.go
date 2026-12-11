package backend_test

import (
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"cloudian/cloudian-scale/internal/cache"
	"cloudian/cloudian-scale/internal/httpserver"
	"cloudian/cloudian-scale/internal/module/auth"
	"cloudian/cloudian-scale/internal/module/cart"
	"cloudian/cloudian-scale/internal/module/catalog"
	"cloudian/cloudian-scale/internal/module/flashsale"
	"cloudian/cloudian-scale/internal/module/order"

	"github.com/alicebob/miniredis/v2"
	"github.com/redis/go-redis/v9"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// newCachedRouter is one API instance with the catalog cache on; several of them may share one Redis.
func newCachedRouter(t *testing.T, database *gorm.DB, server *miniredis.Miniredis) http.Handler {
	t.Helper()
	client := redis.NewClient(&redis.Options{Addr: server.Addr(), MaxRetries: -1})
	t.Cleanup(func() { _ = client.Close() })
	authService, err := auth.NewService(database, bcrypt.MinCost)
	if err != nil {
		t.Fatalf("auth service: %v", err)
	}
	catalogService, err := catalog.NewService(database)
	if err != nil {
		t.Fatalf("catalog service: %v", err)
	}
	flashSaleService, err := flashsale.NewService(database)
	if err != nil {
		t.Fatalf("flash sale service: %v", err)
	}
	cartService, err := cart.NewService(database)
	if err != nil {
		t.Fatalf("cart service: %v", err)
	}
	queries, err := order.NewOrderQueries(database)
	if err != nil {
		t.Fatalf("order queries: %v", err)
	}
	cfg := cache.Config{Enabled: true, CatalogTTL: 30 * time.Second, FlashSaleTTL: 5 * time.Second, FallbackConcurrency: 4}
	return httpserver.NewRouter(httpserver.Dependencies{
		Database: databasePingerStub{}, AuthService: authService, CatalogService: catalogService,
		InventoryService: mustInventoryService(t, database), FlashSaleService: flashSaleService,
		CartService: cartService, OrderQueries: queries, CheckoutService: checkoutNewService(t, database),
		SecureCookies: true, CatalogCache: cache.NewCatalogCache(client, database, cfg),
	})
}

func cacheProductOf(t *testing.T, database *gorm.DB, skuID string) string {
	t.Helper()
	var productID string
	if err := database.Raw(`SELECT product_id FROM skus WHERE id = ?`, skuID).Scan(&productID).Error; err != nil {
		t.Fatalf("product of sku: %v", err)
	}
	return productID
}

// PERF-05: a read is served from Redis on any instance until an admin change retires it on all of them.
func TestCatalogCacheIsSharedAndAdminWritesInvalidateEveryInstance(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	server := miniredis.RunT(t)
	first, second := newCachedRouter(t, database, server), newCachedRouter(t, database, server)
	productID := cacheProductOf(t, database, cartSeedSKU(t, database, cartSKUOptions{}))
	path := "/api/products/" + productID
	visitor := newTestClient(first)

	if response := visitor.send(t, http.MethodGet, path, nil); response.Code != http.StatusOK || response.Header().Get("X-Cache") != "MISS" {
		t.Fatalf("first read = %d %q, want 200 MISS", response.Code, response.Header().Get("X-Cache"))
	}
	cartExec(t, database, `UPDATE products SET name = 'Changed behind the cache' WHERE id = ?`, productID)
	cached := visitor.on(second).send(t, http.MethodGet, path, nil)
	if cached.Header().Get("X-Cache") != "HIT" || strings.Contains(cached.Body.String(), "Changed behind the cache") {
		t.Fatalf("other instance = %q %s, want the shared cached entry", cached.Header().Get("X-Cache"), cached.Body.String())
	}

	admin := newCatalogAdminClient(t, first, database)
	if response := admin.send(t, http.MethodPatch, "/api/admin/products/"+productID, map[string]any{"name": "Renamed by admin"}, admin.csrfHeader()...); response.Code != http.StatusOK {
		t.Fatalf("admin rename = %d %s", response.Code, response.Body.String())
	}
	fresh := visitor.on(second).send(t, http.MethodGet, path, nil)
	if fresh.Header().Get("X-Cache") != "MISS" || !strings.Contains(fresh.Body.String(), "Renamed by admin") {
		t.Fatalf("after admin write = %q %s, want a fresh read on every instance", fresh.Header().Get("X-Cache"), fresh.Body.String())
	}
}

// An offer must not be served after its sale ends: the entry expires at the sale boundary, not after the full TTL.
func TestCatalogCacheEntryExpiresAtTheSaleBoundary(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	server := miniredis.RunT(t)
	router := newCachedRouter(t, database, server)
	skuID := cartSeedSKU(t, database, cartSKUOptions{})
	cartSeedSale(t, database, skuID, cartSaleOptions{EndsInSecs: 4})
	if response := newTestClient(router).send(t, http.MethodGet, "/api/products/"+cacheProductOf(t, database, skuID), nil); response.Code != http.StatusOK {
		t.Fatalf("read = %d", response.Code)
	}
	// The entry is stored after the response, off the request path: wait briefly for it.
	var keys []string
	var ttl time.Duration
	for deadline := time.Now().Add(2 * time.Second); ttl == 0 && time.Now().Before(deadline); time.Sleep(20 * time.Millisecond) {
		keys = server.Keys()
		for _, key := range keys {
			if strings.HasPrefix(key, "catalog:0:/api/products/") {
				ttl = server.TTL(key)
			}
		}
	}
	if ttl <= 0 || ttl > 4*time.Second {
		t.Fatalf("entry ttl = %s (keys %v), want at most the 4 s left in the sale", ttl, keys)
	}
}

// TEST-22: with Redis down, checkout still runs on PostgreSQL and public reads fall back within the budget.
func TestCheckoutAndCatalogKeepWorkingWhileRedisIsDown(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	server := miniredis.RunT(t)
	router := newCachedRouter(t, database, server)
	customer := cartNewCustomer(t, router, database, "cache-outage")
	skuID := cartSeedSKU(t, database, cartSKUOptions{OnHand: 5})
	line := cartAdd(t, customer.testClient, skuID, 1)
	server.Close()

	if response := customer.send(t, http.MethodGet, "/api/products", nil); response.Code != http.StatusOK || response.Header().Get("X-Cache") != "BYPASS" {
		t.Fatalf("read during outage = %d %q, want 200 BYPASS", response.Code, response.Header().Get("X-Cache"))
	}
	request := checkoutRequestFromPreview(checkoutPreviewRequest(t, customer.testClient, line))
	placed := customer.send(t, http.MethodPost, "/api/orders", request, append(customer.csrfHeader(), "Idempotency-Key", "cache-outage-order")...)
	if placed.Code != http.StatusCreated {
		t.Fatalf("checkout during Redis outage = %d %s", placed.Code, placed.Body.String())
	}
	if reserved := orderAPIReserved(t, database, skuID); reserved != 1 {
		t.Fatalf("reserved = %d, want 1 from PostgreSQL", reserved)
	}
}

// Simultaneous misses on a cold entry all succeed; how many reach PostgreSQL is reported, not hidden (PRD: add
// stampede protection only if measurements show it is needed).
func TestSimultaneousColdReadsAllSucceed(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	router := newCachedRouter(t, database, miniredis.RunT(t))
	productID := cacheProductOf(t, database, cartSeedSKU(t, database, cartSKUOptions{}))
	var mutex sync.Mutex
	results := map[string]int{}
	cartRunParallel(12, func(int) {
		response := newTestClient(router).send(t, http.MethodGet, "/api/products/"+productID, nil)
		mutex.Lock()
		defer mutex.Unlock()
		results[response.Header().Get("X-Cache")+" "+http.StatusText(response.Code)]++
	})
	for result := range results {
		if !strings.HasSuffix(result, "OK") {
			t.Fatalf("results = %v, want every read to succeed", results)
		}
	}
	t.Logf("12 simultaneous cold reads: %v", results)
}
