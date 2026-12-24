package order

import (
	"testing"
	"time"

	"github.com/prometheus/client_golang/prometheus"
)

func TestCheckoutStageAndTxMetricsRecordBoundedSeries(t *testing.T) {
	ObserveCheckoutTxDuration(OutcomeCreated, 12*time.Millisecond)
	ObserveCheckoutStageDuration(CheckoutStageIdempotencyClaim, 2*time.Millisecond)
	ObserveCheckoutStageDuration(CheckoutStageLockAndQuote, 6*time.Millisecond)
	ObserveCheckoutStageDuration(CheckoutStagePersistOrder, 4*time.Millisecond)
	IncCheckoutLockTimeout(CheckoutStageLockAndQuote)

	families, err := prometheus.DefaultGatherer.Gather()
	if err != nil {
		t.Fatalf("gather metrics: %v", err)
	}
	found := map[string]bool{}
	for _, family := range families {
		found[family.GetName()] = true
	}
	for _, required := range []string{
		"salescale_checkout_tx_duration_seconds",
		"salescale_checkout_stage_duration_seconds",
		"salescale_checkout_lock_timeouts_total",
	} {
		if !found[required] {
			t.Fatalf("expected metric %q to be gathered from default registry", required)
		}
	}
}
