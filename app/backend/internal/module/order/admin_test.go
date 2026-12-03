package order

import (
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestAdminPageBounds(t *testing.T) {
	for _, tc := range []struct {
		query         string
		limit, offset int
		ok            bool
	}{
		{"", 20, 0, true}, {"?limit=100&offset=10", 100, 10, true},
		{"?limit=101", 0, 0, false}, {"?offset=-1", 0, 0, false},
	} {
		t.Run(tc.query, func(t *testing.T) {
			c, _ := gin.CreateTestContext(httptest.NewRecorder())
			c.Request = httptest.NewRequest("GET", "/"+tc.query, nil)
			limit, offset, ok := adminPage(c)
			if limit != tc.limit || offset != tc.offset || ok != tc.ok {
				t.Fatalf("got (%d,%d,%v), want (%d,%d,%v)", limit, offset, ok, tc.limit, tc.offset, tc.ok)
			}
		})
	}
}
