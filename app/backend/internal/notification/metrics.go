package notification

import (
	"context"
	"log/slog"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
	"gorm.io/gorm"
)

// Publish results label salescale_outbox_publish_total.
const (
	PublishResultPublished = "published"
	PublishResultFailed    = "failed"
	PublishResultLeaseLost = "lease_lost"
)

// Delivery outcomes label salescale_notification_deliveries_total. Every delivery the worker receives ends in
// exactly one outcome: stored (new inbox row), duplicate (event ID already stored), retried, dead_lettered,
// or requeued (the retry route itself failed and RabbitMQ will redeliver).
const (
	DeliveryOutcomeStored       = "stored"
	DeliveryOutcomeDuplicate    = "duplicate"
	DeliveryOutcomeRetried      = "retried"
	DeliveryOutcomeDeadLettered = "dead_lettered"
	DeliveryOutcomeRequeued     = "requeued"
)

var (
	outboxPublishes = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "salescale_outbox_publish_total",
		Help: "Outbox publish attempts by result; failed attempts stay in the outbox and are retried with backoff.",
	}, []string{"result"})

	notificationDeliveries = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "salescale_notification_deliveries_total",
		Help: "Order event deliveries handled by the notification worker, by final outcome.",
	}, []string{"outcome"})

	notificationDeliveryLag = promauto.NewHistogram(prometheus.HistogramOpts{
		Name: "salescale_notification_delivery_lag_seconds",
		Help: "Time from the order status change (event occurred_at) to the first commit of its inbox notification.",
		// Seconds: normal path, retry delays (1s/5s/30s) and broker outages of a few minutes.
		Buckets: []float64{0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120, 300},
	})
)

func recordPublish(result string) {
	outboxPublishes.WithLabelValues(result).Inc()
}

func recordDelivery(outcome string) {
	notificationDeliveries.WithLabelValues(outcome).Inc()
}

// recordStored observes lag only for the first commit of an event, so a redelivery never adds a second,
// larger sample for the same status change.
func recordStored(occurredAt time.Time, inserted bool) {
	if !inserted {
		recordDelivery(DeliveryOutcomeDuplicate)
		return
	}
	recordDelivery(DeliveryOutcomeStored)
	lag := time.Since(occurredAt).Seconds()
	if lag < 0 {
		lag = 0
	}
	notificationDeliveryLag.Observe(lag)
}

// OutboxBacklogCollector reads the unpublished outbox on every scrape, so the age of the oldest pending event
// is exact even while the publisher is stuck or disconnected from RabbitMQ.
type OutboxBacklogCollector struct {
	database *gorm.DB
	timeout  time.Duration
	pending  *prometheus.Desc
	oldest   *prometheus.Desc
	up       *prometheus.Desc
}

func NewOutboxBacklogCollector(database *gorm.DB) *OutboxBacklogCollector {
	return &OutboxBacklogCollector{
		database: database,
		timeout:  2 * time.Second,
		pending: prometheus.NewDesc("salescale_outbox_unpublished_events",
			"Outbox events not yet confirmed by RabbitMQ.", nil, nil),
		oldest: prometheus.NewDesc("salescale_outbox_oldest_unpublished_age_seconds",
			"Age by database time of the oldest unpublished outbox event; 0 when the outbox is drained.", nil, nil),
		up: prometheus.NewDesc("salescale_outbox_backlog_scrape_success",
			"1 when the last outbox backlog query succeeded, 0 when it failed.", nil, nil),
	}
}

func (collector *OutboxBacklogCollector) Describe(descriptions chan<- *prometheus.Desc) {
	descriptions <- collector.pending
	descriptions <- collector.oldest
	descriptions <- collector.up
}

func (collector *OutboxBacklogCollector) Collect(metrics chan<- prometheus.Metric) {
	ctx, cancel := context.WithTimeout(context.Background(), collector.timeout)
	defer cancel()
	backlog, err := ReadOutboxBacklog(ctx, collector.database)
	if err != nil {
		slog.Warn("read outbox backlog for metrics", "error", err)
		metrics <- prometheus.MustNewConstMetric(collector.up, prometheus.GaugeValue, 0)
		return
	}
	metrics <- prometheus.MustNewConstMetric(collector.pending, prometheus.GaugeValue, float64(backlog.Pending))
	metrics <- prometheus.MustNewConstMetric(collector.oldest, prometheus.GaugeValue, backlog.OldestAgeSeconds)
	metrics <- prometheus.MustNewConstMetric(collector.up, prometheus.GaugeValue, 1)
}

type OutboxBacklog struct {
	Pending          int64   `gorm:"column:pending"`
	OldestAgeSeconds float64 `gorm:"column:oldest_age_seconds"`
}

// ReadOutboxBacklog uses the partial index on unpublished events, so it stays cheap while the outbox is drained.
func ReadOutboxBacklog(ctx context.Context, database *gorm.DB) (OutboxBacklog, error) {
	var backlog OutboxBacklog
	err := database.WithContext(ctx).Raw(`
		SELECT count(*) AS pending,
		       COALESCE(EXTRACT(EPOCH FROM clock_timestamp() - min(occurred_at)), 0)::float8 AS oldest_age_seconds
		FROM outbox_events
		WHERE published_at IS NULL`).Scan(&backlog).Error
	return backlog, err
}
