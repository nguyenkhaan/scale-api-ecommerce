package backend_test

import (
	"net/http"
	"testing"
	"time"
)

func TestAdminFlashSaleStatistics(t *testing.T) {
	env := newFlashSaleEnv(t)
	id := env.draft(time.Hour, 2*time.Hour, env.sku(5000)).ID
	path := flashSaleBasePath + "/" + id + "/statistics"
	if response := newTestClient(env.router).send(t, http.MethodGet, path, nil); response.Code != http.StatusUnauthorized {
		t.Fatalf("guest status %d", response.Code)
	}
	response := env.admin.send(t, http.MethodGet, path, nil)
	if response.Code != http.StatusOK {
		t.Fatalf("status %d: %s", response.Code, response.Body.String())
	}
	result := decodeJSON[struct {
		Reserved int64 `json:"reserved"`
		Sold     int64 `json:"sold"`
		Rejected int64 `json:"rejected_checkouts"`
	}](t, response)
	if result.Reserved != 0 || result.Sold != 0 || result.Rejected != 0 {
		t.Fatalf("unexpected statistics: %+v", result)
	}
}
