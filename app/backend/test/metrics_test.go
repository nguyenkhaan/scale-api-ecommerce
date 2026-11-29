package backend_test

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"cloudian/cloudian-scale/internal/httpserver/middleware"
	"cloudian/cloudian-scale/internal/metrics"
	"cloudian/cloudian-scale/internal/module/order"
	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus"
	dto "github.com/prometheus/client_model/go"
	"uuid"
)

// metricValue sums, from the default registry, the samples of name whose labels include every given pair.
// Counters and gauges add their value; histograms add their observation count.
func metricValue(t *testing.T, name string, labels map[string]string) float64 {
	t.Helper()
	families, err := prometheus.DefaultGatherer.Gather()
	if err != nil {
		t.Fatalf("gather metrics: %v", err)
	}
	var total float64
	for _, family := range families {
		if family.GetName() != name {
			continue
		}
		for _, sample := range family.GetMetric() {
			if !metricHasLabels(sample, labels) {
				continue
			}
			switch {
			case sample.GetCounter() != nil:
				total += sample.GetCounter().GetValue()
			case sample.GetGauge() != nil:
				total += sample.GetGauge().GetValue()
			case sample.GetHistogram() != nil:
				total += float64(sample.GetHistogram().GetSampleCount())
			}
		}
	}
	return total
}

func metricHasLabels(sample *dto.Metric, labels map[string]string) bool {
	matched := 0
	for _, pair := range sample.GetLabel() {
		if want, ok := labels[pair.GetName()]; ok && want == pair.GetValue() {
			matched++
		}
	}
	return matched == len(labels)
}

// metricDelta runs action and returns how much each labelled series of name grew.
func metricDelta(t *testing.T, name string, series []map[string]string, action func()) []float64 {
	t.Helper()
	before := make([]float64, len(series))
	for i, labels := range series {
		before[i] = metricValue(t, name, labels)
	}
	action()
	deltas := make([]float64, len(series))
	for i, labels := range series {
		deltas[i] = metricValue(t, name, labels) - before[i]
	}
	return deltas
}

func TestHTTPMetricsLabelRouteTemplatesNotRawPaths(t *testing.T) {
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.Use(middleware.MetricsMiddleware())
	engine.GET("/api/orders/:id", func(c *gin.Context) { c.Status(http.StatusOK) })
	orderID := uuid.New().String()
	name := "salescale_http_request_duration_seconds"
	series := []map[string]string{
		{"route": "/api/orders/:id", "method": "GET", "status": "200"},
		{"route": "unmatched", "method": "GET", "status": "404"},
		{"route": "unmatched", "method": "OTHER", "status": "404"},
	}
	deltas := metricDelta(t, name, series, func() {
		for _, request := range []*http.Request{
			httptest.NewRequest(http.MethodGet, "/api/orders/"+orderID, nil),
			httptest.NewRequest(http.MethodGet, "/no/such/route", nil),
			httptest.NewRequest("BREW", "/api/orders/"+orderID, nil),
		} {
			engine.ServeHTTP(httptest.NewRecorder(), request)
		}
	})
	for i, delta := range deltas {
		if delta != 1 {
			t.Errorf("series %v grew by %v, want 1", series[i], delta)
		}
	}
	if metricValue(t, name, map[string]string{"route": "/api/orders/" + orderID}) != 0 {
		t.Error("a raw path with an order ID became a route label")
	}
}

func TestMetricsServerServesRegistryOnItsOwnListener(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	if addr, err := metrics.Start(ctx, "  ", nil); err != nil || addr != "" {
		t.Fatalf("empty address = %q, %v; want metrics disabled", addr, err)
	}
	addr, err := metrics.Start(ctx, "127.0.0.1:0", nil)
	if err != nil {
		t.Fatalf("start metrics: %v", err)
	}
	client := &http.Client{Timeout: 5 * time.Second}
	response, err := client.Get("http://" + addr + "/metrics")
	if err != nil {
		t.Fatalf("scrape metrics: %v", err)
	}
	body, _ := io.ReadAll(response.Body)
	response.Body.Close()
	if response.StatusCode != http.StatusOK || !strings.Contains(string(body), "go_goroutines") {
		t.Fatalf("scrape = %d, body has Go runtime metrics = %v", response.StatusCode, strings.Contains(string(body), "go_goroutines"))
	}
	if posted, err := client.Post("http://"+addr+"/metrics", "text/plain", nil); err == nil {
		posted.Body.Close()
		if posted.StatusCode != http.StatusMethodNotAllowed {
			t.Errorf("POST /metrics = %d, want 405", posted.StatusCode)
		}
	}
}

func TestBusinessMetricsCountCommittedOutcomesOnce(t *testing.T) {
	env := newCheckoutPaymentEnv(t)
	paid := env.newFixture(t, 300)
	session := paid.createSession(t)
	eventID := uuid.New().String()
	paymentSeries := []map[string]string{
		{"event_type": "succeeded", "result": "applied"},
		{"event_type": "succeeded", "result": "duplicate"},
	}
	transitions := "salescale_order_transitions_total"
	confirmed := map[string]string{"status": "confirmed", "trigger": order.TriggerPaymentCallback}
	var confirmedDelta []float64
	paymentDeltas := metricDelta(t, "salescale_payment_events_total", paymentSeries, func() {
		confirmedDelta = metricDelta(t, transitions, []map[string]string{confirmed}, func() {
			paid.event(session, "succeeded", eventID)
			paid.event(session, "succeeded", eventID)
		})
	})
	if paymentDeltas[0] != 1 || paymentDeltas[1] != 1 || confirmedDelta[0] != 1 {
		t.Errorf("applied/duplicate events +%v, confirmations +%v; want +1/+1 and +1", paymentDeltas, confirmedDelta)
	}

	cancelled := env.newFixture(t, 300)
	cancel := map[string]string{"status": "cancelled", "trigger": order.TriggerCancel}
	if delta := metricDelta(t, transitions, []map[string]string{cancel}, func() {
		for range 2 {
			cancelled.customer.send(t, http.MethodPost, "/api/orders/"+cancelled.orderID+"/cancel", nil,
				cancelled.customer.csrfHeader()...)
		}
	}); delta[0] != 1 {
		t.Errorf("two cancels counted %v transitions, want 1", delta[0])
	}

	env.newFixture(t, -5)
	expired := map[string]string{"status": "expired", "trigger": order.TriggerExpiryWorker}
	if delta := metricDelta(t, transitions, []map[string]string{expired}, func() {
		if _, err := order.ExpireDue(context.Background(), env.db, 10); err != nil {
			t.Fatalf("expire due orders: %v", err)
		}
	}); delta[0] != 1 {
		t.Errorf("expiry counted %v transitions, want 1", delta[0])
	}
	lifecycleRequireInvariants(t, env.db)
}
