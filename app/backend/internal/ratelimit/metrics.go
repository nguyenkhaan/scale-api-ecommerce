package ratelimit

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// Results: allowed, limited, fallback_allowed / fallback_limited (Redis down, per-instance share of a total budget)
// and error_open (Redis down, a per-caller limit was skipped).
var decisions = promauto.NewCounterVec(prometheus.CounterOpts{
	Name: "salescale_rate_limit_decisions_total",
	Help: "Rate limit decisions by route group and result.",
}, []string{"group", "result"})

func count(group Group, result string) {
	decisions.WithLabelValues(string(group), result).Inc()
}
