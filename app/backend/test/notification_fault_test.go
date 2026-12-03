package backend_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"cloudian/cloudian-scale/internal/module/order"
	"cloudian/cloudian-scale/internal/notification"
	amqp "github.com/rabbitmq/amqp091-go"
	"gorm.io/gorm"
)

func TestNotificationRabbitMQUnavailablePreservesCheckoutAndRecovers(t *testing.T) {
	if os.Getenv("RUN_RABBITMQ_FAULT_TESTS") != "true" {
		t.Skip("set RUN_RABBITMQ_FAULT_TESTS=true to stop and restart the local Compose RabbitMQ service")
	}
	brokerURL := notificationRabbitURL(t)
	parsedURL, err := url.Parse(brokerURL)
	if err != nil || !isLocalRabbitHost(parsedURL.Hostname()) {
		t.Fatal("fault test only supports RabbitMQ on localhost, 127.0.0.1 or ::1")
	}
	requireLocalDockerDaemon(t)
	repoRoot := backendRepositoryRoot(t)
	if output := runRabbitCompose(t, repoRoot, "ps", "--status", "running", "-q", "rabbitmq"); strings.TrimSpace(output) == "" {
		t.Fatal("local Compose RabbitMQ must be running before this test")
	}

	database := openIntegrationDatabase(t).ORM()
	router := cartNewRouter(t, database)
	customer := cartNewCustomer(t, router, database, "notification-outage")
	skuID := cartSeedSKU(t, database, cartSKUOptions{})
	line := cartAdd(t, customer.testClient, skuID, 1)
	request := checkoutRequestFromPreview(checkoutPreviewRequest(t, customer.testClient, line))
	result, err := checkoutPlaceOrder(t, checkoutNewService(t, database), customer.ID, "notification-outage-01", request)
	if err != nil || result.Status != 201 || result.Outcome != order.OutcomeCreated {
		t.Fatalf("checkout result = status %d, outcome %q, err %v; want committed order", result.Status, result.Outcome, err)
	}
	var created order.OrderResponse
	if err := json.Unmarshal(result.Body, &created); err != nil {
		t.Fatalf("decode checkout order: %v", err)
	}
	var eventID string
	if err := database.Raw(`SELECT event_id::text FROM outbox_events WHERE aggregate_id = ? AND event_type = 'order.pending_payment'`, created.ID).Scan(&eventID).Error; err != nil || eventID == "" {
		t.Fatalf("read committed outbox event: event ID %q, err %v", eventID, err)
	}
	assertNotificationOutageState(t, database, created.ID, eventID, true, true)

	// Register recovery before stopping the local broker so a failed assertion cannot leave it down.
	t.Cleanup(func() {
		if err := runRabbitComposeError(repoRoot, "start", "rabbitmq"); err != nil {
			t.Errorf("restart local RabbitMQ during cleanup: %v", err)
		} else if err := waitForRabbitReady(brokerURL, 20*time.Second); err != nil {
			t.Errorf("wait for local RabbitMQ during cleanup: %v", err)
		}
	})
	if err := runRabbitComposeError(repoRoot, "stop", "rabbitmq"); err != nil {
		t.Fatalf("stop local RabbitMQ: %v", err)
	}
	if err := waitForRabbitUnavailable(brokerURL, 10*time.Second); err != nil {
		t.Fatal(err)
	}
	assertNotificationOutageState(t, database, created.ID, eventID, true, true)

	workerContext, cancelWorkers := context.WithCancel(context.Background())
	workerDone := make(chan error, 2)
	go func() { workerDone <- notification.RunOutboxPublisher(workerContext, database, brokerURL) }()
	go func() { workerDone <- notification.RunNotificationWorker(workerContext, database, brokerURL) }()
	t.Cleanup(func() {
		cancelWorkers()
		for range 2 {
			select {
			case err := <-workerDone:
				if err != nil {
					t.Errorf("stop notification worker: %v", err)
				}
			case <-time.After(5 * time.Second):
				t.Error("notification process did not stop after cancellation")
				return
			}
		}
	})
	// Let both processes observe the outage before bringing the broker back.
	time.Sleep(1500 * time.Millisecond)
	assertNotificationOutageState(t, database, created.ID, eventID, true, true)
	if err := runRabbitComposeError(repoRoot, "start", "rabbitmq"); err != nil {
		t.Fatalf("restart local RabbitMQ: %v", err)
	}
	waitForRabbitAndNotification(t, database, brokerURL, created.ID, eventID)
	assertNotificationOutageState(t, database, created.ID, eventID, false, false)
}

func assertNotificationOutageState(t *testing.T, database *gorm.DB, orderID, eventID string, wantPendingOutbox, wantNoNotification bool) {
	t.Helper()
	var state struct {
		OrderStatus   string     `gorm:"column:order_status"`
		PublishedAt   *time.Time `gorm:"column:published_at"`
		Notifications int64      `gorm:"column:notifications"`
	}
	if err := database.Raw(`SELECT o.status AS order_status, e.published_at,
		(SELECT count(*) FROM notifications n WHERE n.event_id = e.event_id) AS notifications
		FROM orders o JOIN outbox_events e ON e.aggregate_id = o.id WHERE o.id = ? AND e.event_id = ?`, orderID, eventID).
		Scan(&state).Error; err != nil {
		t.Fatalf("read order/outbox/inbox state: %v", err)
	}
	if state.OrderStatus != string(order.StatusPendingPayment) {
		t.Fatalf("order status = %q, want pending_payment", state.OrderStatus)
	}
	if wantPendingOutbox != (state.PublishedAt == nil) {
		t.Fatalf("outbox published_at = %v, want pending=%t", state.PublishedAt, wantPendingOutbox)
	}
	if wantNoNotification && state.Notifications != 0 {
		t.Fatalf("notifications for event = %d, want none while broker is down", state.Notifications)
	}
	if !wantNoNotification && state.Notifications != 1 {
		t.Fatalf("notifications for event = %d, want exactly one", state.Notifications)
	}
}

func waitForRabbitAndNotification(t *testing.T, database *gorm.DB, brokerURL, orderID, eventID string) {
	t.Helper()
	deadline := time.NewTimer(75 * time.Second)
	defer deadline.Stop()
	ticker := time.NewTicker(250 * time.Millisecond)
	defer ticker.Stop()
	for {
		connection, err := amqp.Dial(brokerURL)
		if err == nil {
			_ = connection.Close()
			var state struct {
				PublishedAt   *time.Time `gorm:"column:published_at"`
				Notifications int64      `gorm:"column:notifications"`
			}
			if err := database.Raw(`SELECT e.published_at,
				(SELECT count(*) FROM notifications n WHERE n.event_id = e.event_id) AS notifications
				FROM outbox_events e WHERE e.aggregate_id = ? AND e.event_id = ?`, orderID, eventID).
				Scan(&state).Error; err != nil {
				t.Fatalf("check recovered notification state: %v", err)
			}
			if state.PublishedAt != nil && state.Notifications == 1 {
				return
			}
		}
		select {
		case <-deadline.C:
			t.Fatalf("RabbitMQ recovery did not publish and consume the outbox event within 75 seconds")
		case <-ticker.C:
		}
	}
}

func waitForRabbitReady(brokerURL string, timeout time.Duration) error {
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		connection, err := amqp.Dial(brokerURL)
		if err == nil {
			return connection.Close()
		}
		time.Sleep(250 * time.Millisecond)
	}
	return fmt.Errorf("RabbitMQ did not become reachable within %s", timeout)
}

func waitForRabbitUnavailable(brokerURL string, timeout time.Duration) error {
	deadline := time.Now().Add(timeout)
	for time.Now().Before(deadline) {
		connection, err := amqp.Dial(brokerURL)
		if err != nil {
			return nil
		}
		_ = connection.Close()
		time.Sleep(250 * time.Millisecond)
	}
	return fmt.Errorf("RabbitMQ remained reachable after docker compose stop for %s", timeout)
}

func backendRepositoryRoot(t *testing.T) string {
	t.Helper()
	_, source, _, ok := runtime.Caller(0)
	if !ok {
		t.Fatal("resolve fault test source path")
	}
	return filepath.Clean(filepath.Join(filepath.Dir(source), "../../.."))
}

func isLocalRabbitHost(host string) bool {
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}

func TestIsLocalDockerEndpoint(t *testing.T) {
	for endpoint, want := range map[string]bool{
		"unix:///var/run/docker.sock":    true,
		"tcp://localhost:2376":           true,
		"tcp://127.0.0.1:2376":           true,
		"tcp://[::1]:2376":               true,
		"tcp://192.168.1.10:2376":        false,
		"tcp://docker.example.test:2376": false,
		"ssh://cloud@example.test":       false,
		"":                               false,
	} {
		t.Run(endpoint, func(t *testing.T) {
			if got := isLocalDockerEndpoint(endpoint); got != want {
				t.Fatalf("isLocalDockerEndpoint(%q) = %t, want %t", endpoint, got, want)
			}
		})
	}
}

func isLocalDockerEndpoint(endpoint string) bool {
	parsed, err := url.Parse(endpoint)
	if err != nil {
		return false
	}
	switch parsed.Scheme {
	case "unix":
		return parsed.Path != ""
	case "tcp":
		return isLocalRabbitHost(parsed.Hostname())
	default:
		return false
	}
}

func requireLocalDockerDaemon(t *testing.T) {
	t.Helper()
	contextName := strings.TrimSpace(os.Getenv("DOCKER_CONTEXT"))
	if contextName == "" && strings.TrimSpace(os.Getenv("DOCKER_HOST")) != "" {
		if !isLocalDockerEndpoint(os.Getenv("DOCKER_HOST")) {
			t.Fatal("fault test only supports a local Docker daemon endpoint")
		}
		return
	}
	if contextName == "" {
		output, err := exec.Command("docker", "context", "show").Output()
		if err != nil {
			t.Fatalf("read Docker context: %v", err)
		}
		contextName = strings.TrimSpace(string(output))
	}
	output, err := exec.Command("docker", "context", "inspect", contextName, "--format", "{{.Endpoints.docker.Host}}").Output()
	if err != nil {
		t.Fatalf("inspect Docker context: %v", err)
	}
	if !isLocalDockerEndpoint(strings.TrimSpace(string(output))) {
		t.Fatal("fault test only supports a local Docker daemon endpoint")
	}
}

func runRabbitCompose(t *testing.T, repoRoot string, args ...string) string {
	t.Helper()
	output, err := runRabbitComposeOutput(repoRoot, args...)
	if err != nil {
		t.Fatalf("docker compose %s: %v", strings.Join(args, " "), err)
	}
	return output
}

func runRabbitComposeError(repoRoot string, args ...string) error {
	_, err := runRabbitComposeOutput(repoRoot, args...)
	return err
}

func runRabbitComposeOutput(repoRoot string, args ...string) (string, error) {
	commandArgs := append([]string{"compose"}, args...)
	command := exec.Command("docker", commandArgs...)
	command.Dir = repoRoot
	output, err := command.CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("%w (%s)", err, strings.TrimSpace(string(output)))
	}
	return string(output), nil
}
