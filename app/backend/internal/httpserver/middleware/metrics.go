package middleware

import (
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// The buckets include the checkout targets (p95 <= 0.5 s, p99 <= 1 s) as exact bounds.
var httpRequestDuration = promauto.NewHistogramVec(prometheus.HistogramOpts{
	Name:    "salescale_http_request_duration_seconds",
	Help:    "HTTP request latency by route template, method and status code.",
	Buckets: []float64{0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5},
}, []string{"route", "method", "status"})

var knownMethods = map[string]bool{
	http.MethodGet: true, http.MethodHead: true, http.MethodPost: true, http.MethodPut: true,
	http.MethodPatch: true, http.MethodDelete: true, http.MethodOptions: true,
}

// MetricsMiddleware records every request under its route template, never the raw path, and folds unknown
// methods into one value, so IDs and junk requests cannot create new series (NFR-10). It must be the first
// middleware so CORS preflights and recovered panics are measured too.
func MetricsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		started := time.Now()
		c.Next()
		route := c.FullPath()
		if route == "" {
			route = "unmatched"
		}
		method := c.Request.Method
		if !knownMethods[method] {
			method = "OTHER"
		}
		httpRequestDuration.WithLabelValues(route, method, strconv.Itoa(c.Writer.Status())).
			Observe(time.Since(started).Seconds())
	}
}
