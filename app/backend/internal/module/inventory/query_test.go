package inventory

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestDecodeInventoryListQuerySupportsServerSearch(t *testing.T) {
	gin.SetMode(gin.TestMode)

	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodGet, "/api/admin/inventories?limit=25&query=%20BENCH-0042%20", nil)
	q, violations := decodeInventoryListQuery(c)
	if len(violations) != 0 {
		t.Fatalf("unexpected violations: %+v", violations)
	}
	if q.Limit != 25 || q.Query != "BENCH-0042" {
		t.Fatalf("decoded query = %+v, want limit=25 query=BENCH-0042", q)
	}

	w2 := httptest.NewRecorder()
	c2, _ := gin.CreateTestContext(w2)
	c2.Request = httptest.NewRequest(http.MethodGet, "/api/admin/inventories?query="+strings.Repeat("a", 101), nil)
	_, violations = decodeInventoryListQuery(c2)
	if len(violations) != 1 || violations[0].Field != "query" {
		t.Fatalf("expected query length violation, got %+v", violations)
	}
}
