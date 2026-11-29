package main

import (
	"cloudian/cloudian-scale/internal/module/order"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// Expired orders are counted once, by salescale_order_transitions_total{trigger="expiry_worker"}; these series
// cover the rest of the worker's contract: scanned, lost races, errors, backlog and lateness past the deadline.
var (
	expiryScanned = promauto.NewCounter(prometheus.CounterOpts{
		Name: "salescale_expiry_scanned_total",
		Help: "Due pending orders read by the expiry worker.",
	})
	expiryLostRace = promauto.NewCounter(prometheus.CounterOpts{
		Name: "salescale_expiry_lost_race_total",
		Help: "Due orders another worker held or another path (payment, cancel) had already ended.",
	})
	expiryOrderErrors = promauto.NewCounter(prometheus.CounterOpts{
		Name: "salescale_expiry_order_errors_total",
		Help: "Due orders the worker failed to expire; they stay due and are retried next cycle.",
	})
	expiryCycleFailures = promauto.NewCounter(prometheus.CounterOpts{
		Name: "salescale_expiry_cycle_failures_total",
		Help: "Expiry cycles that could not read or count due orders.",
	})
	expiryBacklog = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "salescale_expiry_backlog",
		Help: "Pending orders still past their deadline after the last successful cycle.",
	})
	expiryLateness = promauto.NewHistogram(prometheus.HistogramOpts{
		Name:    "salescale_expiry_cycle_max_lateness_seconds",
		Help:    "Largest database-time delay past expires_at among the orders one cycle expired.",
		Buckets: []float64{0.5, 1, 2, 5, 10, 30, 60, 120, 300},
	})
)

func recordCycle(stats order.ExpiryStats, err error) {
	expiryScanned.Add(float64(stats.Scanned))
	expiryLostRace.Add(float64(stats.LostRace))
	expiryOrderErrors.Add(float64(stats.Errors))
	if err != nil {
		expiryCycleFailures.Inc()
		return
	}
	expiryBacklog.Set(float64(stats.Remaining))
	if stats.Expired > 0 {
		expiryLateness.Observe(stats.MaxLatenessSeconds)
	}
}
