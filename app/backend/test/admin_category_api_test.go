package backend_test

import (
	"net/http"
	"testing"

	"cloudian/cloudian-scale/internal/model"
)

func TestAdminCategoryCreationRequiresAuthenticationAndCSRF(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	router := newCatalogRouter(t, database)
	body := map[string]any{"name": "Điện tử", "slug": "dien-tu", "description": "Thiết bị", "is_visible": true}
	guest := newTestClient(router)
	if response := guest.send(t, http.MethodPost, "/api/admin/categories", body); response.Code != http.StatusUnauthorized {
		t.Fatalf("guest status = %d, want 401; body = %s", response.Code, response.Body.String())
	}
	admin := newCatalogAdminClient(t, router, database)
	if response := admin.send(t, http.MethodPost, "/api/admin/categories", body); response.Code != http.StatusForbidden {
		t.Fatalf("missing CSRF status = %d, want 403; body = %s", response.Code, response.Body.String())
	}
	response := admin.send(t, http.MethodPost, "/api/admin/categories", body, admin.csrfHeader()...)
	if response.Code != http.StatusCreated {
		t.Fatalf("creation status = %d, want 201; body = %s", response.Code, response.Body.String())
	}
	category := decodeJSON[model.Category](t, response)
	if response := admin.send(t, http.MethodPost, "/api/admin/categories", body, admin.csrfHeader()...); response.Code != http.StatusConflict {
		t.Fatalf("duplicate slug status = %d, want 409; body = %s", response.Code, response.Body.String())
	}
	body["is_visible"] = false
	if response := admin.send(t, http.MethodPut, "/api/admin/categories/"+category.ID, body, admin.csrfHeader()...); response.Code != http.StatusOK {
		t.Fatalf("hide status = %d: %s", response.Code, response.Body.String())
	}
	if response := guest.send(t, http.MethodGet, "/api/categories", nil); response.Code != http.StatusOK || len(decodeJSON[struct {
		Items []model.Category `json:"items"`
	}](t, response).Items) != 0 {
		t.Fatalf("hidden category remains public: %s", response.Body.String())
	}
}
