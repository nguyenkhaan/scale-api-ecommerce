package backend_test

import (
	"net/http"
	"testing"

	"cloudian/cloudian-scale/internal/httpserver/middleware"
	"cloudian/cloudian-scale/internal/model"
	"cloudian/cloudian-scale/internal/module/auth"
	"cloudian/cloudian-scale/internal/module/order"
	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

func TestAdminOrdersAndReconciliationsRequireAdmin(t *testing.T) {
	db := openIntegrationDatabase(t).ORM()
	authService, err := auth.NewService(db, bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	queries, err := order.NewOrderQueries(db)
	if err != nil {
		t.Fatal(err)
	}
	router := gin.New()
	api := router.Group("/api")
	session := middleware.RequireSession(authService)
	auth.RegisterRoutes(api, auth.NewController(authService, true), session)
	order.RegisterAdminOrderRoutes(api, queries, session, middleware.RequireRole(model.RoleAdmin))
	guest := newTestClient(router)
	for _, path := range []string{"/api/admin/orders", "/api/admin/payment-reconciliations"} {
		if response := guest.send(t, http.MethodGet, path, nil); response.Code != http.StatusUnauthorized {
			t.Fatalf("guest %s: %d", path, response.Code)
		}
	}
	admin := newCatalogAdminClient(t, router, db)
	for _, path := range []string{"/api/admin/orders", "/api/admin/payment-reconciliations"} {
		response := admin.send(t, http.MethodGet, path, nil)
		if response.Code != http.StatusOK {
			t.Fatalf("admin %s: %d %s", path, response.Code, response.Body.String())
		}
		page := decodeJSON[struct {
			Items   []any `json:"items"`
			HasMore bool  `json:"has_more"`
		}](t, response)
		if page.Items == nil || len(page.Items) != 0 || page.HasMore {
			t.Errorf("empty admin page %s: %s, want items: [] and has_more: false", path, response.Body.String())
		}
	}
	customer := cartNewCustomer(t, router, db, "order-admin-customer")
	if response := customer.testClient.send(t, http.MethodGet, "/api/admin/orders", nil); response.Code != http.StatusForbidden {
		t.Fatalf("customer access: %d", response.Code)
	}
	orderID, _ := orderAPISeedOrder(t, db, customer.ID, 300, 1)
	if response := admin.send(t, http.MethodGet, "/api/admin/orders/"+orderID, nil); response.Code != http.StatusOK {
		t.Fatalf("order detail: %d %s", response.Code, response.Body.String())
	}
}

func TestAdminReviewDoesNotChangeOrderOrInventory(t *testing.T) {
	db := openIntegrationDatabase(t).ORM()
	authService, err := auth.NewService(db, bcrypt.MinCost)
	if err != nil {
		t.Fatal(err)
	}
	queries, err := order.NewOrderQueries(db)
	if err != nil {
		t.Fatal(err)
	}
	router := gin.New()
	api := router.Group("/api")
	session := middleware.RequireSession(authService)
	auth.RegisterRoutes(api, auth.NewController(authService, true), session)
	order.RegisterAdminOrderRoutes(api, queries, session, middleware.RequireRole(model.RoleAdmin))
	admin := newCatalogAdminClient(t, router, db)
	customer := cartNewCustomer(t, router, db, "review-customer")
	orderID, skuID := orderAPISeedOrder(t, db, customer.ID, 300, 1)
	beforeStatus, beforeReserved := orderAPIStatus(t, db, orderID), orderAPIReserved(t, db, skuID)
	var sessionID, eventID, reviewID string
	if err := db.Raw(`INSERT INTO payment_sessions (order_id,status,amount,currency,simulator_reference) SELECT id,'pending',total_amount,currency,'review-session' FROM orders WHERE id=? RETURNING id`, orderID).Scan(&sessionID).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Raw(`INSERT INTO payment_events (event_id,payment_session_id,event_type,amount,currency,payload_hash,source_verified,result) VALUES (gen_random_uuid(),?,'succeeded',25000,'VND',decode(repeat('00',32),'hex'),true,'late') RETURNING id`, sessionID).Scan(&eventID).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Raw(`INSERT INTO payment_reconciliations (payment_event_id,order_id,reason) VALUES (?,?,'late') RETURNING id`, eventID, orderID).Scan(&reviewID).Error; err != nil {
		t.Fatal(err)
	}
	list := admin.send(t, http.MethodGet, "/api/admin/payment-reconciliations?status=open", nil)
	if list.Code != http.StatusOK {
		t.Fatalf("list: %d %s", list.Code, list.Body.String())
	}
	page := decodeJSON[struct {
		Items []struct {
			PaymentSessionID *string `json:"payment_session_id"`
		} `json:"items"`
	}](t, list)
	if len(page.Items) != 1 || page.Items[0].PaymentSessionID == nil || *page.Items[0].PaymentSessionID != sessionID {
		t.Fatalf("payment session in list: %+v, want %s", page.Items, sessionID)
	}
	response := admin.send(t, http.MethodPost, "/api/admin/payment-reconciliations/"+reviewID+"/review", map[string]any{"note": "Reviewed"}, admin.csrfHeader()...)
	if response.Code != http.StatusNoContent {
		t.Fatalf("review: %d %s", response.Code, response.Body.String())
	}
	if orderAPIStatus(t, db, orderID) != beforeStatus || orderAPIReserved(t, db, skuID) != beforeReserved {
		t.Fatal("review changed order or inventory")
	}
	var status string
	if err := db.Raw(`SELECT status FROM payment_reconciliations WHERE id=?`, reviewID).Scan(&status).Error; err != nil || status != "reviewed" {
		t.Fatalf("review status %q: %v", status, err)
	}
}
