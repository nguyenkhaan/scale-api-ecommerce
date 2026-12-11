package backend_test

import (
	"context"
	"os"
	"testing"
	"time"

	"cloudian/cloudian-scale/internal/notification"
	"github.com/joho/godotenv"
	amqp "github.com/rabbitmq/amqp091-go"
)

func TestNotificationPublisherRequiresConfirmedRoutablePersistentDelivery(t *testing.T) {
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
	queue, err := channel.QueueDeclare("", false, true, true, false, nil)
	if err != nil {
		t.Fatalf("declare temporary test queue: %v", err)
	}
	if err := channel.QueueBind(queue.Name, "test.notification", notification.OrderEventsExchange, false, nil); err != nil {
		t.Fatalf("bind temporary test queue: %v", err)
	}
	publisher, err := notification.NewConfirmedPublisher(channel)
	if err != nil {
		t.Fatalf("enable publisher confirms: %v", err)
	}
	event := notification.OutboxEvent{
		EventID: "00000000-0000-4000-8000-000000000026", EventType: "test.notification",
		Payload: []byte(`{"schema_version":1}`), OccurredAt: time.Now().UTC(),
	}
	if err := publisher.Publish(context.Background(), event); err != nil {
		t.Fatalf("publish routable event: %v", err)
	}
	delivery, ok, err := channel.Get(queue.Name, true)
	if err != nil || !ok {
		t.Fatalf("get confirmed event = ok %t, err %v; want delivery", ok, err)
	}
	if delivery.MessageId != event.EventID || delivery.DeliveryMode != amqp.Persistent || string(delivery.Body) != string(event.Payload) {
		t.Fatalf("delivery = id %q mode %d body %s; want persistent event %q", delivery.MessageId, delivery.DeliveryMode, delivery.Body, event.EventID)
	}
	event.EventID = "00000000-0000-4000-8000-000000000027"
	event.EventType = "test.unroutable"
	if err := publisher.Publish(context.Background(), event); err == nil {
		t.Fatal("publish to an unbound route succeeded; want mandatory return")
	}
}

func notificationRabbitConnection(t *testing.T) *amqp.Connection {
	t.Helper()
	brokerURL := notificationRabbitURL(t)
	connection, err := amqp.Dial(brokerURL)
	if err != nil {
		t.Fatalf("connect local RabbitMQ: %v", err)
	}
	return connection
}

func notificationRabbitURL(t *testing.T) string {
	t.Helper()
	brokerURL := os.Getenv("RABBITMQ_URL")
	if brokerURL == "" {
		// Same source as TEST_DATABASE_URL: a test run alone must not depend on another test loading .env first.
		_ = godotenv.Load("../.env")
		brokerURL = os.Getenv("RABBITMQ_URL")
	}
	if brokerURL == "" {
		t.Skip("set RABBITMQ_URL to run the local RabbitMQ integration check")
	}
	return brokerURL
}
