package flashsale

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"cloudian/cloudian-scale/internal/httpserver/problem"
	"github.com/gin-gonic/gin"
)

func TestFlashSaleConflictPreservesSpecificCode(t *testing.T) {
	for _, code := range []string{problem.CodeSaleNotDraft, problem.CodeSaleWindowEnded, problem.CodeSaleItemInUse, problem.CodeSaleQuotaBelowCommitted, problem.CodeSaleCannotCancelSchedule, problem.CodeSaleCannotStop} {
		t.Run(code, func(t *testing.T) {
			response := httptest.NewRecorder()
			ctx, _ := gin.CreateTestContext(response)
			abortWithError(ctx, saleConflict(code, "conflict"))
			var body problem.Problem
			if err := json.Unmarshal(response.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if response.Code != http.StatusConflict || body.Code != code {
				t.Fatalf("got status %d and code %q", response.Code, body.Code)
			}
		})
	}
}
