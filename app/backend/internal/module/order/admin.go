package order

import (
	"net/http"
	"strconv"
	"strings"
	"time"
	"uuid"

	"cloudian/cloudian-scale/internal/httpserver/problem"
	"cloudian/cloudian-scale/internal/module/auth"
	"github.com/gin-gonic/gin"
)

func RegisterAdminOrderRoutes(api *gin.RouterGroup, q *OrderQueries, session, admin gin.HandlerFunc) {
	g := api.Group("/admin", session, admin)
	g.GET("/orders", q.listAdmin)
	g.GET("/orders/:orderId", q.getAdmin)
	g.GET("/payment-reconciliations", q.listReconciliations)
	g.POST("/payment-reconciliations/:id/review", q.reviewReconciliation)
}

func adminPage(c *gin.Context) (int, int, bool) {
	limit, offset := 20, 0
	var err error
	if s := c.Query("limit"); s != "" {
		limit, err = strconv.Atoi(s)
		if err != nil || limit < 1 || limit > 100 {
			problem.AbortValidation(c, []problem.Violation{{Field: "limit", Reason: "must be between 1 and 100"}})
			return 0, 0, false
		}
	}
	if s := c.Query("offset"); s != "" {
		offset, err = strconv.Atoi(s)
		if err != nil || offset < 0 || offset > 100000 {
			problem.AbortValidation(c, []problem.Violation{{Field: "offset", Reason: "must be between 0 and 100000"}})
			return 0, 0, false
		}
	}
	return limit, offset, true
}

func (q *OrderQueries) listAdmin(c *gin.Context) {
	limit, offset, ok := adminPage(c)
	if !ok {
		return
	}
	query := q.db.WithContext(c.Request.Context()).Table("orders o").Select("o.id, o.order_number, o.status, o.total_amount, o.currency, o.created_at, o.expires_at")
	if number := strings.TrimSpace(c.Query("order_number")); number != "" {
		query = query.Where("o.order_number = ?", number)
	}
	if status := c.Query("status"); status != "" {
		found := false
		for _, s := range orderStatuses {
			if s == status {
				found = true
			}
		}
		if !found {
			problem.AbortValidation(c, []problem.Violation{{Field: "status", Reason: "invalid status"}})
			return
		}
		query = query.Where("o.status = ?", status)
	}
	for _, f := range []struct{ name, op string }{{"from", ">="}, {"to", "<"}} {
		if raw := c.Query(f.name); raw != "" {
			t, err := time.Parse(time.RFC3339, raw)
			if err != nil {
				problem.AbortValidation(c, []problem.Violation{{Field: f.name, Reason: "must be RFC3339"}})
				return
			}
			query = query.Where("o.created_at "+f.op+" ?", t)
		}
	}
	rows := []struct {
		ID          string    `json:"id"`
		OrderNumber string    `json:"order_number"`
		Status      string    `json:"status"`
		TotalAmount int64     `json:"total_amount"`
		Currency    string    `json:"currency"`
		CreatedAt   time.Time `json:"created_at"`
		ExpiresAt   time.Time `json:"expires_at"`
	}{}
	if err := query.Order("o.created_at DESC, o.id DESC").Limit(limit + 1).Offset(offset).Scan(&rows).Error; err != nil {
		problem.AbortInternal(c, err)
		return
	}
	more := len(rows) > limit
	if more {
		rows = rows[:limit]
	}
	c.JSON(http.StatusOK, gin.H{"items": rows, "has_more": more})
}

func (q *OrderQueries) getAdmin(c *gin.Context) {
	id, err := uuid.Parse(c.Param("orderId"))
	if err != nil {
		problem.AbortValidation(c, []problem.Violation{{Field: "orderId", Reason: "must be a UUID"}})
		return
	}
	var rows []orderRow
	if err := q.db.WithContext(c.Request.Context()).Raw(orderSelect+" WHERE o.id = ?", id.String()).Scan(&rows).Error; err != nil {
		problem.AbortInternal(c, err)
		return
	}
	if len(rows) == 0 {
		problem.Abort(c, http.StatusNotFound, problem.CodeNotFound, "Order not found.")
		return
	}
	items, err := attachItems(c.Request.Context(), q.db, rows)
	if err != nil {
		problem.AbortInternal(c, err)
		return
	}
	var events []struct {
		EventID    string    `json:"event_id"`
		EventType  string    `json:"event_type"`
		Result     string    `json:"result"`
		ReceivedAt time.Time `json:"received_at"`
	}
	if err := q.db.WithContext(c.Request.Context()).Raw(`SELECT e.event_id, e.event_type, e.result, e.received_at FROM payment_events e JOIN payment_sessions s ON s.id=e.payment_session_id WHERE s.order_id=? ORDER BY e.received_at DESC LIMIT 100`, id.String()).Scan(&events).Error; err != nil {
		problem.AbortInternal(c, err)
		return
	}
	var timestamps struct {
		TerminalAt *time.Time `gorm:"column:terminal_at"`
	}
	if err := q.db.WithContext(c.Request.Context()).Raw(`SELECT terminal_at FROM orders WHERE id = ?`, id.String()).Scan(&timestamps).Error; err != nil {
		problem.AbortInternal(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"order": items[0], "terminal_at": timestamps.TerminalAt, "payment_events": events})
}

func (q *OrderQueries) listReconciliations(c *gin.Context) {
	limit, offset, ok := adminPage(c)
	if !ok {
		return
	}
	query := q.db.WithContext(c.Request.Context()).Table("payment_reconciliations r").Select("r.id, r.order_id, r.payment_event_id, e.payment_session_id, r.reason, r.status, r.review_note, r.reviewed_by, r.reviewed_at, r.created_at, e.event_id, e.event_type, e.result, e.amount, e.currency, e.source_verified, e.received_at").Joins("JOIN payment_events e ON e.id=r.payment_event_id")
	if status := c.Query("status"); status != "" {
		if status != "open" && status != "reviewed" {
			problem.AbortValidation(c, []problem.Violation{{Field: "status", Reason: "must be open or reviewed"}})
			return
		}
		query = query.Where("r.status = ?", status)
	}
	if id := c.Query("order_id"); id != "" {
		if _, err := uuid.Parse(id); err != nil {
			problem.AbortValidation(c, []problem.Violation{{Field: "order_id", Reason: "must be a UUID"}})
			return
		}
		query = query.Where("r.order_id = ?", id)
	}
	rows := make([]map[string]any, 0)
	if err := query.Order("r.created_at DESC, r.id DESC").Limit(limit + 1).Offset(offset).Scan(&rows).Error; err != nil {
		problem.AbortInternal(c, err)
		return
	}
	more := len(rows) > limit
	if more {
		rows = rows[:limit]
	}
	c.JSON(http.StatusOK, gin.H{"items": rows, "has_more": more})
}

func (q *OrderQueries) reviewReconciliation(c *gin.Context) {
	id, err := uuid.Parse(c.Param("id"))
	if err != nil {
		problem.AbortValidation(c, []problem.Violation{{Field: "id", Reason: "must be a UUID"}})
		return
	}
	var body struct {
		Note string `json:"note"`
	}
	if c.ShouldBindJSON(&body) != nil || len(strings.TrimSpace(body.Note)) == 0 || len(body.Note) > 2000 {
		problem.AbortValidation(c, []problem.Violation{{Field: "note", Reason: "must contain 1 to 2000 bytes"}})
		return
	}
	identity, ok := auth.CurrentIdentity(c)
	if !ok {
		problem.Abort(c, http.StatusUnauthorized, problem.CodeUnauthenticated, "Authentication required.")
		return
	}
	result := q.db.WithContext(c.Request.Context()).Exec(`UPDATE payment_reconciliations SET status='reviewed', review_note=?, reviewed_by=?, reviewed_at=now() WHERE id=?`, strings.TrimSpace(body.Note), identity.UserID, id.String())
	if result.Error != nil {
		problem.AbortInternal(c, result.Error)
		return
	}
	if result.RowsAffected == 0 {
		problem.Abort(c, http.StatusNotFound, problem.CodeNotFound, "Reconciliation not found.")
		return
	}
	c.Status(http.StatusNoContent)
}
