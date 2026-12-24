package backend_test

import (
	"context"
	"errors"
	"testing"

	"cloudian/cloudian-scale/internal/migration"
)

func TestSchemaCompatibilityDetectsMissingMigration15AndPassesOnceApplied(t *testing.T) {
	db := openFreshMigrationSchema(t)
	ctx := context.Background()

	if err := migration.UpTo(ctx, db.SQL(), 14); err != nil {
		t.Fatalf("migrate up to 14: %v", err)
	}
	status, err := migration.CheckAPISchema(ctx, db.SQL())
	if !errors.Is(err, migration.ErrSchemaIncompatible) {
		t.Fatalf("expected ErrSchemaIncompatible at version 14, got status=%+v err=%v", status, err)
	}
	if status.CurrentVersion != 14 {
		t.Fatalf("current version = %d, want 14", status.CurrentVersion)
	}

	if err := migration.Run(ctx, db.SQL(), migration.CommandUp); err != nil {
		t.Fatalf("migrate up to latest: %v", err)
	}
	status, err = migration.CheckAPISchema(ctx, db.SQL())
	if err != nil {
		t.Fatalf("expected compatible schema after migrate up, got status=%+v err=%v", status, err)
	}
	if !status.Compatible() || status.CurrentVersion < migration.MinRequiredSchemaVersion {
		t.Fatalf("unexpected compatible status: %+v", status)
	}
}
