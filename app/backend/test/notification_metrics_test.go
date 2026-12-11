package backend_test

import (
	"context"
	"testing"
	"time"

	"cloudian/cloudian-scale/internal/module/order"
	"cloudian/cloudian-scale/internal/notification"
	"github.com/prometheus/client_golang/prometheus"
	amqp "github.com/rabbitmq/amqp091-go"
	"gorm.io/gorm"
	"uuid"
)

func TestNotificationMetricsCountStoredDuplicateAndFirstCommitLag(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	fixture := newLifecycleFixture(t, database, 300)
	payload := insertNotificationOutboxEvent(t, database, fixture)
	consumer, err := notification.NewConsumer(database, nil)
	if err != nil {
		t.Fatalf("create notification consumer: %v", err)
	}
	storedBefore := metricValue(t, "salescale_notification_deliveries_total", map[string]string{"outcome": "stored"})
	duplicateBefore := metricValue(t, "salescale_notification_deliveries_total", map[string]string{"outcome": "duplicate"})
	lagBefore := metricValue(t, "salescale_notification_delivery_lag_seconds", nil)

	delivery := amqp.Delivery{Body: payload}
	for attempt := 0; attempt < 2; attempt++ {
		if err := consumer.Process(context.Background(), delivery); err != nil {
			t.Fatalf("process delivery %d: %v", attempt+1, err)
		}
	}

	if got := metricValue(t, "salescale_notification_deliveries_total", map[string]string{"outcome": "stored"}) - storedBefore; got != 1 {
		t.Fatalf("stored deliveries delta = %v; want 1", got)
	}
	if got := metricValue(t, "salescale_notification_deliveries_total", map[string]string{"outcome": "duplicate"}) - duplicateBefore; got != 1 {
		t.Fatalf("duplicate deliveries delta = %v; want 1", got)
	}
	if got := metricValue(t, "salescale_notification_delivery_lag_seconds", nil) - lagBefore; got != 1 {
		t.Fatalf("lag samples delta = %v; want one sample for the first commit only", got)
	}
}

func TestOutboxBacklogCollectorReportsOldestUnpublishedAge(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	fixture := newLifecycleFixture(t, database, 300)
	insertNotificationOutboxEvent(t, database, fixture)
	if err := database.Exec(`UPDATE outbox_events SET occurred_at = clock_timestamp() - interval '90 seconds'
		WHERE aggregate_id = ?`, fixture.orderID).Error; err != nil {
		t.Fatalf("age outbox event: %v", err)
	}
	registry := prometheus.NewRegistry()
	registry.MustRegister(notification.NewOutboxBacklogCollector(database))

	values := gatherGauges(t, registry)
	if values["salescale_outbox_backlog_scrape_success"] != 1 || values["salescale_outbox_unpublished_events"] != 1 {
		t.Fatalf("backlog metrics = %v; want one pending event and a successful scrape", values)
	}
	if age := values["salescale_outbox_oldest_unpublished_age_seconds"]; age < 90 || age > 120 {
		t.Fatalf("oldest unpublished age = %v; want about 90 seconds", age)
	}

	if err := database.Exec(`UPDATE outbox_events SET published_at = clock_timestamp() WHERE aggregate_id = ?`,
		fixture.orderID).Error; err != nil {
		t.Fatalf("publish outbox event: %v", err)
	}
	values = gatherGauges(t, registry)
	if values["salescale_outbox_unpublished_events"] != 0 || values["salescale_outbox_oldest_unpublished_age_seconds"] != 0 {
		t.Fatalf("drained backlog metrics = %v; want zero pending and zero age", values)
	}
}

// TEST-29 through the running worker: a poison message takes three bounded retries into the DLQ while a valid
// event published behind it is still delivered, so one bad message never blocks the queue.
func TestNotificationWorkerDeadLettersPoisonMessageWithoutBlockingValidEvents(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	brokerURL := notificationRabbitURL(t)
	connection := notificationRabbitConnection(t)
	defer connection.Close()
	channel, err := connection.Channel()
	if err != nil {
		t.Fatalf("open RabbitMQ channel: %v", err)
	}
	defer channel.Close()
	if err := notification.DeclareTopology(channel); err != nil {
		t.Fatalf("declare notification topology: %v", err)
	}
	publisher, err := notification.NewConfirmedPublisher(channel)
	if err != nil {
		t.Fatalf("enable publisher confirms: %v", err)
	}
	retriedBefore := metricValue(t, "salescale_notification_deliveries_total", map[string]string{"outcome": "retried"})
	deadBefore := metricValue(t, "salescale_notification_deliveries_total", map[string]string{"outcome": "dead_lettered"})
	publishedBefore := metricValue(t, "salescale_outbox_publish_total", map[string]string{"result": "published"})

	poisonID := "poison-" + uuid.New().String()
	if err := publisher.Publish(context.Background(), notification.OutboxEvent{
		EventID: poisonID, EventType: string(notification.EventOrderConfirmed),
		Payload: []byte(`{"event_id":"not-a-uuid","schema_version":1}`), OccurredAt: time.Now(),
	}); err != nil {
		t.Fatalf("publish poison message: %v", err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	workerDone := make(chan error, 1)
	publisherDone := make(chan error, 1)
	go func() { workerDone <- notification.RunNotificationWorker(ctx, database, brokerURL) }()
	go func() { publisherDone <- notification.RunOutboxPublisher(ctx, database, brokerURL) }()
	defer func() {
		cancel()
		<-workerDone
		<-publisherDone
	}()

	fixture := newLifecycleFixture(t, database, 300)
	insertNotificationOutboxEvent(t, database, fixture)
	waitForCondition(t, 10*time.Second, "valid event reaches the inbox behind the poison message", func() bool {
		var count int64
		if err := database.Raw(`SELECT count(*) FROM notifications WHERE order_id = ?`, fixture.orderID).Scan(&count).Error; err != nil {
			t.Fatalf("count notifications: %v", err)
		}
		return count == 1
	})

	// Retries wait 1s, 5s and 30s before the fourth failure routes to the DLQ.
	deadLetter := waitForRabbitMessageByID(t, channel, notification.NotificationDLQ, poisonID, 60*time.Second)
	if deadLetter.Headers[notification.NotificationRetryHeader] != int32(3) ||
		deadLetter.Headers["notification_failure_reason"] != "processing failed" {
		t.Fatalf("DLQ headers = %#v; want three retries and a failure reason", deadLetter.Headers)
	}
	var poisonRows int64
	if err := database.Raw(`SELECT count(*) FROM notifications WHERE event_id::text = ?`, poisonID).Scan(&poisonRows).Error; err != nil {
		t.Fatalf("count poison notifications: %v", err)
	}
	if poisonRows != 0 {
		t.Fatalf("poison message created %d notifications; want none", poisonRows)
	}
	// The DLQ header already proves three retries. Another worker sharing the queue (a lab worker left running)
	// may handle some of them, so the in-process counters only have to show this worker routed at least one.
	routed := metricValue(t, "salescale_notification_deliveries_total", map[string]string{"outcome": "retried"}) - retriedBefore +
		metricValue(t, "salescale_notification_deliveries_total", map[string]string{"outcome": "dead_lettered"}) - deadBefore
	if routed < 1 {
		t.Fatalf("retried + dead-lettered deliveries delta = %v; want at least 1", routed)
	}
	if got := metricValue(t, "salescale_outbox_publish_total", map[string]string{"result": "published"}) - publishedBefore; got < 1 {
		t.Fatalf("published outbox delta = %v; want at least 1", got)
	}
}

func insertNotificationOutboxEvent(t *testing.T, database *gorm.DB, fixture lifecycleFixture) []byte {
	t.Helper()
	if err := database.Transaction(func(tx *gorm.DB) error {
		return notification.InsertOrderStatusEvent(tx, fixture.orderID, fixture.userID, string(order.StatusPendingPayment))
	}); err != nil {
		t.Fatalf("insert outbox event: %v", err)
	}
	var row struct {
		Payload []byte `gorm:"column:payload"`
	}
	if err := database.Raw(`SELECT payload FROM outbox_events WHERE aggregate_id = ?`, fixture.orderID).Scan(&row).Error; err != nil {
		t.Fatalf("read outbox payload: %v", err)
	}
	return row.Payload
}

func gatherGauges(t *testing.T, registry *prometheus.Registry) map[string]float64 {
	t.Helper()
	families, err := registry.Gather()
	if err != nil {
		t.Fatalf("gather collector: %v", err)
	}
	values := map[string]float64{}
	for _, family := range families {
		for _, sample := range family.GetMetric() {
			values[family.GetName()] += sample.GetGauge().GetValue()
		}
	}
	return values
}

func waitForCondition(t *testing.T, timeout time.Duration, description string, done func() bool) {
	t.Helper()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		if done() {
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("timed out after %s waiting for: %s", timeout, description)
}

func waitForRabbitMessageByID(t *testing.T, channel *amqp.Channel, queue, messageID string, timeout time.Duration) amqp.Delivery {
	t.Helper()
	// Hold other dead letters unacknowledged while searching, then return them to the queue untouched.
	var held []amqp.Delivery
	defer func() {
		for _, message := range held {
			_ = message.Nack(false, true)
		}
	}()
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		message, ok, err := channel.Get(queue, false)
		if err != nil {
			t.Fatalf("read queue %s: %v", queue, err)
		}
		if !ok {
			time.Sleep(100 * time.Millisecond)
			continue
		}
		if message.MessageId == messageID {
			_ = message.Ack(false)
			return message
		}
		held = append(held, message)
	}
	t.Fatalf("message %s did not reach %s within %s", messageID, queue, timeout)
	return amqp.Delivery{}
}
