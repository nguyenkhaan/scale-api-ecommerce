package backend_test

import (
	"net/http"
	"testing"
)

func TestStoreSettingsArePublicAndOnlyAdminCanUpdate(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	router := newCatalogRouter(t, database)
	guest := newTestClient(router)
	body := map[string]any{"name": "Cửa hàng", "description": "Demo", "logo_url": "https://example.com/logo.png", "contact": "hello@example.com", "timezone": "Asia/Ho_Chi_Minh"}
	if response := guest.send(t, http.MethodPut, "/api/admin/store", body); response.Code != http.StatusUnauthorized {
		t.Fatalf("guest update: %d", response.Code)
	}
	admin := newCatalogAdminClient(t, router, database)
	if response := admin.send(t, http.MethodPut, "/api/admin/store", body, admin.csrfHeader()...); response.Code != http.StatusOK {
		t.Fatalf("admin update: %d %s", response.Code, response.Body.String())
	}
	if response := guest.send(t, http.MethodGet, "/api/store", nil); response.Code != http.StatusOK {
		t.Fatalf("public read: %d %s", response.Code, response.Body.String())
	}
	body["timezone"] = "invalid/timezone"
	if response := admin.send(t, http.MethodPut, "/api/admin/store", body, admin.csrfHeader()...); response.Code != http.StatusUnprocessableEntity {
		t.Fatalf("invalid timezone: %d %s", response.Code, response.Body.String())
	}
}
