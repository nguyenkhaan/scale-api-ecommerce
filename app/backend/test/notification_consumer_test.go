package backend_test

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"cloudian/cloudian-scale/internal/module/order"
	"cloudian/cloudian-scale/internal/notification"
	amqp "github.com/rabbitmq/amqp091-go"
	"gorm.io/gorm"
)

func TestNotificationConsumerCommitsOneOwnerRowPerEventID(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	fixture := newLifecycleFixture(t, database, 300)
	if err := database.Transaction(func(tx *gorm.DB) error {
		return notification.InsertOrderStatusEvent(tx, fixture.orderID, fixture.userID, string(order.StatusPendingPayment))
	}); err != nil {
		t.Fatalf("insert outbox event: %v", err)
	}
	var eventRow struct {
		Payload []byte `gorm:"column:payload"`
	}
	if err := database.Raw(`SELECT payload FROM outbox_events WHERE aggregate_id = ?`, fixture.orderID).Scan(&eventRow).Error; err != nil {
		t.Fatalf("read event payload: %v", err)
	}
	eventBody := eventRow.Payload
	consumer, err := notification.NewConsumer(database, nil)
	if err != nil {
		t.Fatalf("create notification consumer: %v", err)
	}
	delivery := amqp.Delivery{Body: eventBody}
	if err := consumer.Process(context.Background(), delivery); err != nil {
		t.Fatalf("process first delivery: %v", err)
	}
	if err := consumer.Process(context.Background(), delivery); err != nil {
		t.Fatalf("process redelivery: %v", err)
	}

	var notificationRow struct {
		EventID string `gorm:"column:event_id"`
		UserID  string `gorm:"column:user_id"`
		OrderID string `gorm:"column:order_id"`
		Type    string `gorm:"column:type"`
		Body    string `gorm:"column:body"`
	}
	if err := database.Raw(`SELECT event_id, user_id, order_id, type, body FROM notifications WHERE order_id = ?`, fixture.orderID).Scan(&notificationRow).Error; err != nil {
		t.Fatalf("read notification: %v", err)
	}
	var event notification.OrderEvent
	if err := json.Unmarshal(eventBody, &event); err != nil {
		t.Fatalf("decode event: %v", err)
	}
	if notificationRow.EventID != event.EventID || notificationRow.UserID != fixture.userID || notificationRow.OrderID != fixture.orderID ||
		notificationRow.Type != string(notification.EventOrderPendingPayment) || notificationRow.Body == "" {
		t.Fatalf("notification = %+v; want one owner-scoped event row", notificationRow)
	}
	var count int64
	if err := database.Raw(`SELECT count(*) FROM notifications WHERE event_id = ?`, event.EventID).Scan(&count).Error; err != nil {
		t.Fatalf("count notifications: %v", err)
	}
	if count != 1 {
		t.Fatalf("notifications for event = %d; want one", count)
	}

	foreignUserID := lifecycleSeedUser(t, database, "notification-foreign@example.com")
	event.UserID = foreignUserID
	conflictingBody, err := json.Marshal(event)
	if err != nil {
		t.Fatal(err)
	}
	if err := consumer.Process(context.Background(), amqp.Delivery{Body: conflictingBody}); err == nil {
		t.Fatal("same event ID with a foreign owner was accepted; want conflict")
	}
}

func TestNotificationConsumerRedeliveryAfterCommitCreatesOneInboxRow(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	fixture := newLifecycleFixture(t, database, 300)
	if err := database.Transaction(func(tx *gorm.DB) error {
		return notification.InsertOrderStatusEvent(tx, fixture.orderID, fixture.userID, string(order.StatusPendingPayment))
	}); err != nil {
		t.Fatalf("insert outbox event: %v", err)
	}
	var eventRow struct {
		Payload []byte `gorm:"column:payload"`
	}
	if err := database.Raw(`SELECT payload FROM outbox_events WHERE aggregate_id = ?`, fixture.orderID).Scan(&eventRow).Error; err != nil {
		t.Fatalf("read event payload: %v", err)
	}
	var event notification.OrderEvent
	if err := json.Unmarshal(eventRow.Payload, &event); err != nil {
		t.Fatalf("decode event payload: %v", err)
	}

	connection := notificationRabbitConnection(t)
	defer connection.Close()
	producerChannel, err := connection.Channel()
	if err != nil {
		t.Fatalf("open publisher channel: %v", err)
	}
	defer producerChannel.Close()
	if err := notification.DeclareTopology(producerChannel); err != nil {
		t.Fatalf("declare notification topology: %v", err)
	}
	queue, err := producerChannel.QueueDeclare("", false, false, true, false, nil)
	if err != nil {
		t.Fatalf("declare redelivery test queue: %v", err)
	}
	if err := producerChannel.QueueBind(queue.Name, "test.notification", notification.OrderEventsExchange, false, nil); err != nil {
		t.Fatalf("bind redelivery test queue: %v", err)
	}
	publishConfirmedTestDelivery(t, producerChannel, "test.notification", amqp.Publishing{
		ContentType: "application/json", DeliveryMode: amqp.Persistent, MessageId: event.EventID,
		Type: string(event.EventType), Body: eventRow.Payload,
	})
	consumer, err := notification.NewConsumer(database, nil)
	if err != nil {
		t.Fatalf("create notification consumer: %v", err)
	}

	firstChannel, err := connection.Channel()
	if err != nil {
		t.Fatalf("open first delivery channel: %v", err)
	}
	firstMessages, err := firstChannel.Consume(queue.Name, "", false, false, false, false, nil)
	if err != nil {
		t.Fatalf("consume first delivery: %v", err)
	}
	first := receiveNotificationDelivery(t, firstMessages)
	if err := consumer.Process(context.Background(), first); err != nil {
		t.Fatalf("commit first delivery: %v", err)
	}
	if err := firstChannel.Close(); err != nil {
		t.Fatalf("close before ACK: %v", err)
	}

	secondChannel, err := connection.Channel()
	if err != nil {
		t.Fatalf("open redelivery channel: %v", err)
	}
	defer secondChannel.Close()
	secondMessages, err := secondChannel.Consume(queue.Name, "", false, false, false, false, nil)
	if err != nil {
		t.Fatalf("consume redelivery: %v", err)
	}
	second := receiveNotificationDelivery(t, secondMessages)
	if !second.Redelivered || second.MessageId != event.EventID {
		t.Fatalf("redelivery = redelivered %t, ID %q; want same event marked redelivered", second.Redelivered, second.MessageId)
	}
	if err := consumer.Process(context.Background(), second); err != nil {
		t.Fatalf("process redelivery: %v", err)
	}
	if err := second.Ack(false); err != nil {
		t.Fatalf("ACK redelivery: %v", err)
	}
	var count int64
	if err := database.Raw(`SELECT count(*) FROM notifications WHERE event_id = ?`, event.EventID).Scan(&count).Error; err != nil {
		t.Fatalf("count persisted notifications: %v", err)
	}
	if count != 1 {
		t.Fatalf("persisted notifications = %d; want one after lost ACK", count)
	}
}

func TestNotificationConsumerRoutesThreeRetriesThenDurableDLQ(t *testing.T) {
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
	consumer, err := notification.NewConsumer(openIntegrationDatabase(t).ORM(), publisher)
	if err != nil {
		t.Fatalf("create notification consumer: %v", err)
	}
	first := amqp.Delivery{
		Headers:     amqp.Table{notification.NotificationRetryHeader: int32(2)},
		ContentType: "application/json", DeliveryMode: amqp.Persistent,
		MessageId: "notification-retry-check-v2", Type: string(notification.EventOrderConfirmed), Body: []byte("invalid event"),
	}
	if err := consumer.RetryOrDeadLetter(context.Background(), first); err != nil {
		t.Fatalf("route final retry: %v", err)
	}
	retry := receiveRabbitMessageByID(t, channel, notification.NotificationRetry30sQueue, first.MessageId)
	if retry.DeliveryMode != amqp.Persistent || retry.Headers[notification.NotificationRetryHeader] != int32(3) {
		t.Fatalf("retry message = mode %d headers %#v; want persistent attempt 3", retry.DeliveryMode, retry.Headers)
	}

	first.Headers = amqp.Table{notification.NotificationRetryHeader: int32(3)}
	first.MessageId = "notification-dead-letter-check-v2"
	if err := consumer.RetryOrDeadLetter(context.Background(), first); err != nil {
		t.Fatalf("route exhausted retries: %v", err)
	}
	deadLetter := receiveRabbitMessageByID(t, channel, notification.NotificationDLQ, first.MessageId)
	if deadLetter.Headers["notification_failure_reason"] != "processing failed" {
		t.Fatalf("DLQ headers = %#v; want bounded-retry failure marker", deadLetter.Headers)
	}
}

func TestNotificationPublisherAndWorkerDeliverOutboxEventEndToEnd(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	fixture := newLifecycleFixture(t, database, 300)
	if err := database.Transaction(func(tx *gorm.DB) error {
		return notification.InsertOrderStatusEvent(tx, fixture.orderID, fixture.userID, string(order.StatusPendingPayment))
	}); err != nil {
		t.Fatalf("insert outbox event: %v", err)
	}
	var eventRow struct {
		EventID string `gorm:"column:event_id"`
	}
	if err := database.Raw(`SELECT event_id::text FROM outbox_events WHERE aggregate_id = ?`, fixture.orderID).Scan(&eventRow).Error; err != nil {
		t.Fatalf("read event ID: %v", err)
	}
	brokerURL := notificationRabbitURL(t)
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	workerDone := make(chan error, 1)
	publisherDone := make(chan error, 1)
	go func() { workerDone <- notification.RunNotificationWorker(ctx, database, brokerURL) }()
	go func() { publisherDone <- notification.RunOutboxPublisher(ctx, database, brokerURL) }()
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		var count int64
		var published bool
		if err := database.Raw(`SELECT count(*) FROM notifications WHERE event_id = ?`, eventRow.EventID).Scan(&count).Error; err != nil {
			t.Fatalf("wait for notification: %v", err)
		}
		if err := database.Raw(`SELECT published_at IS NOT NULL FROM outbox_events WHERE event_id = ?`, eventRow.EventID).Scan(&published).Error; err != nil {
			t.Fatalf("wait for outbox publish: %v", err)
		}
		if count == 1 && published {
			break
		}
		time.Sleep(25 * time.Millisecond)
	}
	var count int64
	if err := database.Raw(`SELECT count(*) FROM notifications WHERE event_id = ?`, eventRow.EventID).Scan(&count).Error; err != nil {
		t.Fatalf("read final notification count: %v", err)
	}
	if count != 1 {
		cancel()
		t.Fatal("outbox event did not reach the notification inbox before timeout")
	}
	var published bool
	if err := database.Raw(`SELECT published_at IS NOT NULL FROM outbox_events WHERE event_id = ?`, eventRow.EventID).Scan(&published).Error; err != nil {
		t.Fatalf("read outbox published state: %v", err)
	}
	if !published {
		cancel()
		t.Fatal("outbox event was consumed but not marked published")
	}
	cancel()
	for name, done := range map[string]<-chan error{"worker": workerDone, "publisher": publisherDone} {
		select {
		case err := <-done:
			if err != nil {
				t.Errorf("%s stopped with error: %v", name, err)
			}
		case <-time.After(3 * time.Second):
			t.Errorf("%s did not stop after cancellation", name)
		}
	}
}

func receiveNotificationDelivery(t *testing.T, deliveries <-chan amqp.Delivery) amqp.Delivery {
	t.Helper()
	timer := time.NewTimer(3 * time.Second)
	defer timer.Stop()
	select {
	case delivery, open := <-deliveries:
		if !open {
			t.Fatal("delivery stream closed before message arrived")
		}
		return delivery
	case <-timer.C:
		t.Fatal("timed out waiting for RabbitMQ delivery")
		return amqp.Delivery{}
	}
}

func publishConfirmedTestDelivery(t *testing.T, channel *amqp.Channel, routingKey string, message amqp.Publishing) {
	t.Helper()
	if err := channel.Confirm(false); err != nil {
		t.Fatalf("enable test publisher confirms: %v", err)
	}
	confirmations := channel.NotifyPublish(make(chan amqp.Confirmation, 1))
	returns := channel.NotifyReturn(make(chan amqp.Return, 1))
	if err := channel.PublishWithContext(context.Background(), notification.OrderEventsExchange, routingKey, true, false, message); err != nil {
		t.Fatalf("publish test delivery: %v", err)
	}
	select {
	case confirmation, open := <-confirmations:
		if !open || !confirmation.Ack {
			t.Fatal("RabbitMQ did not confirm the test delivery")
		}
	case <-time.After(3 * time.Second):
		t.Fatal("timed out waiting for RabbitMQ confirm")
	}
	select {
	case returned := <-returns:
		t.Fatalf("RabbitMQ returned test delivery: %s", returned.ReplyText)
	default:
	}
}

func receiveRabbitMessageByID(t *testing.T, channel *amqp.Channel, queue, messageID string) amqp.Delivery {
	t.Helper()
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		message, ok, err := channel.Get(queue, true)
		if err != nil {
			t.Fatalf("read queue %s: %v", queue, err)
		}
		if ok && message.MessageId == messageID {
			return message
		}
		if !ok {
			time.Sleep(20 * time.Millisecond)
		}
	}
	t.Fatalf("message %q did not reach queue %s", messageID, queue)
	return amqp.Delivery{}
}
