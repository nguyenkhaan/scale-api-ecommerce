package order

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

// Triggers name the paths that call Finish; together with the resulting status they label transitions.
const (
	TriggerPaymentCallback = "payment_callback"
	TriggerPaymentSession  = "payment_session"
	TriggerCancel          = "cancel"
	TriggerExpiryWorker    = "expiry_worker"
)

var orderTransitions = promauto.NewCounterVec(prometheus.CounterOpts{
	Name: "salescale_order_transitions_total",
	Help: "Committed exits from pending_payment by resulting status and the path that applied them.",
}, []string{"status", "trigger"})

// RecordTransition counts a transition Finish applied. Call it only after the surrounding transaction
// committed, so a rolled-back transition is never counted.
func RecordTransition(transition Transition, trigger string) {
	if transition.Applied {
		orderTransitions.WithLabelValues(transition.Status, trigger).Inc()
	}
}
