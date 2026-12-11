package backend_test

import (
	"net/http"
	"strings"
	"testing"

	"cloudian/cloudian-scale/internal/httpserver"
	"cloudian/cloudian-scale/internal/module/auth"
	"cloudian/cloudian-scale/internal/module/cart"
	"cloudian/cloudian-scale/internal/module/catalog"
	"cloudian/cloudian-scale/internal/module/flashsale"
	"cloudian/cloudian-scale/internal/module/inventory"
	notificationmodule "cloudian/cloudian-scale/internal/module/notification"
	"cloudian/cloudian-scale/internal/module/order"
	"cloudian/cloudian-scale/internal/module/payment"
	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// Routes a guest may call: they authenticate the caller themselves (login/register) or carry a signed
// payload (simulator callback, ADR-008). Every other mutation must require a session and CSRF proof.
var publicMutations = map[string]bool{
	"POST /api/auth/login":                  true,
	"POST /api/auth/register":               true,
	"POST /api/payment-callbacks/simulator": true,
}

// guardedTables are fingerprinted before and after the probes: a rejected request must change nothing.
var guardedTables = []string{
	"users", "store_settings", "categories", "products", "skus", "inventories", "inventory_adjustments",
	"flash_sale_campaigns", "flash_sale_items", "flash_sale_customer_usage", "carts", "cart_items",
	"orders", "order_items", "inventory_reservations", "idempotency_records", "payment_sessions",
	"payment_events", "payment_reconciliations", "outbox_events", "notifications",
}

// TEST-24 over the whole route table, so a newly added admin or mutating route is covered automatically:
// guests get 401 on every protected route, customers get 403 on every admin route, cookie mutations without
// a CSRF token get 403, and none of these rejections changes stored data.
func TestEveryRouteEnforcesSessionAdminRoleAndCSRF(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	router := newFullAPIRouter(t, database)
	routes := router.Routes()
	if len(routes) < 40 {
		t.Fatalf("router exposes %d routes; want the full API wired", len(routes))
	}
	guest := newTestClient(router)
	customer := cartNewCustomer(t, router, database, "route-guard")
	before := tableFingerprints(t, database)

	var adminRoutes, protectedMutations int
	for _, route := range routes {
		key := route.Method + " " + route.Path
		path := concreteRoutePath(route.Path)
		public := publicMutations[key] || isPublicRead(route)
		admin := strings.HasPrefix(route.Path, "/api/admin/") || strings.HasPrefix(route.Path, "/api/payment-simulator/")

		if !public {
			if response := guest.send(t, route.Method, path, "{}"); response.Code != http.StatusUnauthorized {
				t.Errorf("guest %s = %d; want 401", key, response.Code)
			}
		}
		if admin {
			adminRoutes++
			response := customer.testClient.send(t, route.Method, path, "{}", customer.testClient.csrfHeader()...)
			if response.Code != http.StatusForbidden {
				t.Errorf("customer %s = %d; want 403", key, response.Code)
			}
		}
		if !public && !safeMethod(route.Method) {
			protectedMutations++
			response := customer.testClient.send(t, route.Method, path, "{}")
			if response.Code != http.StatusForbidden || !strings.Contains(response.Body.String(), "CSRF") {
				t.Errorf("customer without CSRF %s = %d %s; want 403 CSRF rejection", key, response.Code, response.Body.String())
			}
		}
	}
	if adminRoutes < 15 || protectedMutations < 15 {
		t.Fatalf("checked %d admin routes and %d protected mutations; route classification is wrong", adminRoutes, protectedMutations)
	}

	after := tableFingerprints(t, database)
	for _, table := range guardedTables {
		// A login refreshes sessions/throttles only; those tables are deliberately not fingerprinted.
		if before[table] != after[table] {
			t.Errorf("table %s changed after rejected requests", table)
		}
	}
}

func isPublicRead(route gin.RouteInfo) bool {
	if !safeMethod(route.Method) {
		return false
	}
	switch {
	case strings.HasPrefix(route.Path, "/api/health/"),
		route.Path == "/api/store",
		route.Path == "/api/categories",
		strings.HasPrefix(route.Path, "/api/products"),
		strings.HasPrefix(route.Path, "/api/flash-sales"):
		return true
	}
	return false
}

func safeMethod(method string) bool {
	return method == http.MethodGet || method == http.MethodHead || method == http.MethodOptions
}

// concreteRoutePath fills every path parameter with a well-formed UUID that names no stored row.
func concreteRoutePath(path string) string {
	segments := strings.Split(path, "/")
	for index, segment := range segments {
		if strings.HasPrefix(segment, ":") || strings.HasPrefix(segment, "*") {
			segments[index] = "00000000-0000-4000-8000-0000000000ff"
		}
	}
	return strings.Join(segments, "/")
}

func tableFingerprints(t *testing.T, database *gorm.DB) map[string]string {
	t.Helper()
	fingerprints := make(map[string]string, len(guardedTables))
	for _, table := range guardedTables {
		var fingerprint string
		query := `SELECT md5(COALESCE(string_agg(row_data::text, '|' ORDER BY row_data::text), '')) FROM ` + table + ` AS row_data`
		if err := database.Raw(query).Scan(&fingerprint).Error; err != nil {
			t.Fatalf("fingerprint %s: %v", table, err)
		}
		fingerprints[table] = fingerprint
	}
	return fingerprints
}

func newFullAPIRouter(t *testing.T, database *gorm.DB) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)
	authService, err := auth.NewService(database, bcrypt.MinCost)
	if err != nil {
		t.Fatalf("create auth service: %v", err)
	}
	catalogService, err := catalog.NewService(database)
	if err != nil {
		t.Fatalf("create catalog service: %v", err)
	}
	inventoryService, err := inventory.NewService(database)
	if err != nil {
		t.Fatalf("create inventory service: %v", err)
	}
	flashSaleService, err := flashsale.NewService(database)
	if err != nil {
		t.Fatalf("create flash sale service: %v", err)
	}
	cartService, err := cart.NewService(database)
	if err != nil {
		t.Fatalf("create cart service: %v", err)
	}
	queries, err := order.NewOrderQueries(database)
	if err != nil {
		t.Fatalf("create order queries: %v", err)
	}
	notificationService, err := notificationmodule.NewService(database)
	if err != nil {
		t.Fatalf("create notification service: %v", err)
	}
	paymentService, err := payment.NewService(database,
		payment.Config{SimulatorEnabled: true, SimulatorSecret: paymentTestSecret, OperatorKey: paymentTestOperatorKey},
		&paymentRouterSender{delivered: make(chan paymentDelivered, 1)})
	if err != nil {
		t.Fatalf("create payment service: %v", err)
	}
	return httpserver.NewRouter(httpserver.Dependencies{
		Database: databasePingerStub{}, AuthService: authService, CatalogService: catalogService,
		InventoryService: inventoryService, FlashSaleService: flashSaleService, CartService: cartService,
		OrderQueries: queries, CheckoutService: checkoutNewService(t, database), PaymentService: paymentService,
		NotificationService: notificationService, SecureCookies: true,
	})
}
