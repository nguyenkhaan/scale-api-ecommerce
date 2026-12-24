package migration

import (
	"errors"
	"strings"
	"testing"
)

func TestEvaluateSchemaStatus(t *testing.T) {
	compatibleExact := SchemaStatus{CurrentVersion: 15, MinRequiredVersion: 15}
	if err := evaluateSchemaStatus(compatibleExact); err != nil {
		t.Fatalf("version 15 should be compatible: %v", err)
	}

	compatibleNewer := SchemaStatus{CurrentVersion: 17, MinRequiredVersion: 15}
	if err := evaluateSchemaStatus(compatibleNewer); err != nil {
		t.Fatalf("newer forward-compatible version 17 should be compatible: %v", err)
	}

	olderVersion := SchemaStatus{CurrentVersion: 14, MinRequiredVersion: 15, MissingTables: []string{"outbox_events", "notifications"}}
	err := evaluateSchemaStatus(olderVersion)
	if !errors.Is(err, ErrSchemaIncompatible) {
		t.Fatalf("expected ErrSchemaIncompatible for version 14, got %v", err)
	}
	if !strings.Contains(err.Error(), "version 14 < required minimum 15") || !strings.Contains(err.Error(), "outbox_events") {
		t.Fatalf("unexpected error message: %v", err)
	}

	missingTableOnly := SchemaStatus{CurrentVersion: 15, MinRequiredVersion: 15, MissingTables: []string{"notifications"}}
	if err := evaluateSchemaStatus(missingTableOnly); !errors.Is(err, ErrSchemaIncompatible) {
		t.Fatalf("expected ErrSchemaIncompatible when required table is missing, got %v", err)
	}
}
