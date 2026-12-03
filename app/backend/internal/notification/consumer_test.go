package notification

import (
	"encoding/json"
	"testing"
	"time"
)

func TestParseOrderEventRequiresKnownVersionAndExactSchema(t *testing.T) {
	valid := OrderEvent{
		EventID: "00000000-0000-4000-8000-000000000026", EventType: EventOrderConfirmed,
		OrderID: "00000000-0000-4000-8000-000000000027", UserID: "00000000-0000-4000-8000-000000000028",
		OccurredAt: time.Date(2026, time.December, 3, 10, 0, 0, 0, time.UTC), SchemaVersion: 1,
	}
	body, err := json.Marshal(valid)
	if err != nil {
		t.Fatal(err)
	}
	if event, err := ParseOrderEvent(body); err != nil || event != valid {
		t.Fatalf("ParseOrderEvent(valid) = %+v, %v; want %+v", event, err, valid)
	}

	unknownVersion := valid
	unknownVersion.SchemaVersion = 2
	unknownBody, _ := json.Marshal(unknownVersion)
	withUnknownField := append(append([]byte(nil), body[:len(body)-1]...), []byte(`,"recipient_phone":"0901234567"}`)...)
	for name, input := range map[string][]byte{
		"unknown version": unknownBody,
		"unknown field":   withUnknownField,
		"oversized":       make([]byte, 4097),
		"invalid JSON":    []byte(`{"schema_version":`),
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := ParseOrderEvent(input); err == nil {
				t.Fatal("ParseOrderEvent() error = nil; want invalid event error")
			}
		})
	}
}

func TestNotificationRetryPolicyUsesThreeDelaysThenDLQ(t *testing.T) {
	for _, test := range []struct {
		attempt     int
		queue       string
		nextAttempt int
		dead        bool
	}{
		{0, NotificationRetry1sQueue, 1, false},
		{1, NotificationRetry5sQueue, 2, false},
		{2, NotificationRetry30sQueue, 3, false},
		{3, "", 3, true},
	} {
		queue, nextAttempt, dead := RetryDestination(test.attempt)
		if queue != test.queue || nextAttempt != test.nextAttempt || dead != test.dead {
			t.Errorf("RetryDestination(%d) = %q, %d, %t; want %q, %d, %t", test.attempt, queue, nextAttempt, dead, test.queue, test.nextAttempt, test.dead)
		}
	}
}
