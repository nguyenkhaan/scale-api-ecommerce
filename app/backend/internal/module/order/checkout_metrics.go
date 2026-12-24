package order

import (
	"log"
	"sync/atomic"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// checkoutRequests separates new orders, replays, business rejections and system errors (testing.md gate
// before E0). code is a stable problem code from the OpenAPI catalog, so the label set stays bounded.
var (
	checkoutRequests = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "salescale_checkout_requests_total",
		Help: "Checkout attempts by outcome and stable problem code (empty when created or failed).",
	}, []string{"outcome", "code"})

	checkoutTxDuration = promauto.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "salescale_checkout_tx_duration_seconds",
		Help:    "Wall-clock duration of the PostgreSQL checkout transaction (including commit/rollback), by outcome.",
		Buckets: []float64{0.002, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5},
	}, []string{"outcome"})

	checkoutStageDuration = promauto.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "salescale_checkout_stage_duration_seconds",
		Help:    "Duration of bounded checkout stages inside the transaction (idempotency_claim, lock_and_quote, persist_order).",
		Buckets: []float64{0.001, 0.002, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5},
	}, []string{"stage"})

	checkoutLockTimeouts = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "salescale_checkout_lock_timeouts_total",
		Help: "Checkout transactions that hit PostgreSQL lock_timeout (55P03) or statement_timeout (57014), by stage.",
	}, []string{"stage"})
)

const (
	CheckoutStageIdempotencyClaim = "idempotency_claim"
	CheckoutStageLockAndQuote     = "lock_and_quote"
	CheckoutStagePersistOrder     = "persist_order"
)

func ObserveCheckoutTxDuration(outcome CheckoutOutcome, d time.Duration) {
	checkoutTxDuration.WithLabelValues(string(outcome)).Observe(d.Seconds())
}

func ObserveCheckoutStageDuration(stage string, d time.Duration) {
	checkoutStageDuration.WithLabelValues(stage).Observe(d.Seconds())
}

func IncCheckoutLockTimeout(stage string) {
	checkoutLockTimeouts.WithLabelValues(stage).Inc()
}

type CheckoutOutcome string

const (
	OutcomeCreated    CheckoutOutcome = "created"
	OutcomeReplayed   CheckoutOutcome = "replayed"
	OutcomeRejected   CheckoutOutcome = "rejected"
	OutcomeConflict   CheckoutOutcome = "conflict"
	OutcomeInProgress CheckoutOutcome = "in_progress"
	OutcomeError      CheckoutOutcome = "error"
)

type CheckoutRecorder interface {
	RecordCheckout(outcome CheckoutOutcome, code string)
}

type CheckoutCounters struct {
	created    atomic.Int64
	replayed   atomic.Int64
	rejected   atomic.Int64
	conflict   atomic.Int64
	inProgress atomic.Int64
	error      atomic.Int64
}

func NewCheckoutCounters() *CheckoutCounters {
	return &CheckoutCounters{}
}

func (c *CheckoutCounters) RecordCheckout(outcome CheckoutOutcome, code string) {
	switch outcome {
	case OutcomeCreated:
		c.created.Add(1)
	case OutcomeReplayed:
		c.replayed.Add(1)
	case OutcomeRejected:
		c.rejected.Add(1)
	case OutcomeConflict:
		c.conflict.Add(1)
	case OutcomeInProgress:
		c.inProgress.Add(1)
	case OutcomeError:
		c.error.Add(1)
	}
	checkoutRequests.WithLabelValues(string(outcome), code).Inc()
	log.Printf("checkout outcome=%s code=%s", outcome, code)
}

func (c *CheckoutCounters) Snapshot() map[CheckoutOutcome]int64 {
	return map[CheckoutOutcome]int64{
		OutcomeCreated: c.created.Load(), OutcomeReplayed: c.replayed.Load(),
		OutcomeRejected: c.rejected.Load(), OutcomeConflict: c.conflict.Load(),
		OutcomeInProgress: c.inProgress.Load(), OutcomeError: c.error.Load(),
	}
}

type noOpCheckoutRecorder struct{}

func (noOpCheckoutRecorder) RecordCheckout(CheckoutOutcome, string) {}
