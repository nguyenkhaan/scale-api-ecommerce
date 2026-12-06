package cache

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// Results: hit, miss, bypass (Redis unavailable, read from PostgreSQL), rejected (bypass budget full, 503),
// store_error and invalidate_error. Labels are route templates, never raw paths.
var cacheRequests = promauto.NewCounterVec(prometheus.CounterOpts{
	Name: "salescale_catalog_cache_requests_total",
	Help: "Public catalog cache lookups by route template and result.",
}, []string{"route", "result"})

func countCache(route, result string) {
	cacheRequests.WithLabelValues(route, result).Inc()
}
