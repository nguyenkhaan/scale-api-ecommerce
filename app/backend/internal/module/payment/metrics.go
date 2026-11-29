package payment

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

var paymentEvents = promauto.NewCounterVec(prometheus.CounterOpts{
	Name: "salescale_payment_events_total",
	Help: "Payment callback deliveries handled, by event type and result (applied, duplicate, rejected, late, conflict); a duplicate is answered from the stored event without a new row.",
}, []string{"event_type", "result"})

// recordPaymentEvent counts one committed delivery. The event type of an unverified delivery is untrusted
// input, so anything outside the two known types is folded into "other" to keep the label set bounded.
func recordPaymentEvent(eventType, result string) {
	if eventType != EventSucceeded && eventType != EventFailed {
		eventType = "other"
	}
	paymentEvents.WithLabelValues(eventType, result).Inc()
}
