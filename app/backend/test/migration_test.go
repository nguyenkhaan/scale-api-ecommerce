package backend_test

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"os"
	"strings"
	"testing"
	"time"

	"cloudian/cloudian-scale/internal/database"
	"cloudian/cloudian-scale/internal/migration"
	"github.com/joho/godotenv"
	"github.com/pressly/goose/v3"
)

func TestMigrationRejectsUnknownCommand(t *testing.T) {
	err := migration.Run(context.Background(), nil, "drop-everything")
	if err == nil {
		t.Fatal("Run() error = nil, want unsupported-command error")
	}
}

func TestDatabaseResetRequiresTestEnvironmentAndConfirmation(t *testing.T) {
	testCases := []struct {
		name         string
		environment  string
		confirmation string
		wantAllowed  bool
	}{
		{name: "test confirmed", environment: "test", confirmation: "true", wantAllowed: true},
		{name: "development rejected", environment: "development", confirmation: "true"},
		{name: "missing confirmation", environment: "test", confirmation: ""},
		{name: "production rejected", environment: "production", confirmation: "true"},
	}

	for _, testCase := range testCases {
		t.Run(testCase.name, func(t *testing.T) {
			allowed := migration.CanResetDatabase(testCase.environment, testCase.confirmation)
			if allowed != testCase.wantAllowed {
				t.Errorf("CanResetDatabase() = %t, want %t", allowed, testCase.wantAllowed)
			}
		})
	}
}

// openFreshMigrationSchema gives a migration test its own empty schema. Repair tests drop tables and rewind
// migrations, so they must never run on the schema the rest of the package shares.
func openFreshMigrationSchema(t *testing.T) *database.Database {
	t.Helper()
	connectionString := strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	if connectionString == "" {
		_ = godotenv.Load("../.env")
		connectionString = strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
	}
	if connectionString == "" {
		t.Skip("set TEST_DATABASE_URL or configure it in ../.env to run PostgreSQL integration tests")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	var token [8]byte
	if _, err := rand.Read(token[:]); err != nil {
		t.Fatal(err)
	}
	schema := "scalingapi_migration_" + hex.EncodeToString(token[:])
	admin, err := database.Open(ctx, connectionString)
	if err != nil {
		t.Fatalf("open admin connection: %v", err)
	}
	if _, err := admin.SQL().ExecContext(ctx, `CREATE SCHEMA "`+schema+`"`); err != nil {
		_ = admin.Close()
		t.Fatalf("create migration schema: %v", err)
	}
	t.Cleanup(func() {
		_, _ = admin.SQL().ExecContext(context.Background(), `DROP SCHEMA IF EXISTS "`+schema+`" CASCADE`)
		_ = admin.Close()
	})
	schemaURL, err := integrationSchemaConnectionString(connectionString, schema)
	if err != nil {
		t.Fatal(err)
	}
	fresh, err := database.Open(ctx, schemaURL)
	if err != nil {
		t.Fatalf("open migration schema: %v", err)
	}
	t.Cleanup(func() { _ = fresh.Close() })
	return fresh
}

// A database that stopped at version 10 with payment_sessions missing is repaired by migrating up from there.
func TestMigrationRepairsMissingPaymentSessionsTable(t *testing.T) {
	testDatabase := openFreshMigrationSchema(t)
	database := testDatabase.ORM()
	if err := migration.UpTo(context.Background(), testDatabase.SQL(), 10); err != nil {
		t.Fatal(err)
	}
	if err := database.Exec("DROP TABLE payment_sessions CASCADE").Error; err != nil {
		t.Fatalf("simulate missing payment_sessions table: %v", err)
	}
	// The fixture removes older migration records while newer migrations remain applied.
	if err := goose.UpContext(context.Background(), testDatabase.SQL(), "sql", goose.WithAllowMissing()); err != nil {
		t.Fatalf("apply repair migration: %v", err)
	}

	var tableCount int
	if err := database.Raw(`SELECT count(*) FROM information_schema.tables
		WHERE table_schema = current_schema() AND table_name = 'payment_sessions'`).Scan(&tableCount).Error; err != nil {
		t.Fatalf("check repaired table: %v", err)
	}
	if tableCount != 1 {
		t.Fatalf("payment_sessions table count = %d, want 1", tableCount)
	}
}

// A database that stopped at version 11 without the payment event tables is repaired by migrating up from there.
func TestMigrationRepairsMissingPaymentEventTables(t *testing.T) {
	testDatabase := openFreshMigrationSchema(t)
	database := testDatabase.ORM()
	if err := migration.UpTo(context.Background(), testDatabase.SQL(), 11); err != nil {
		t.Fatal(err)
	}
	if err := database.Exec("DROP TABLE payment_reconciliations, payment_events CASCADE").Error; err != nil {
		t.Fatalf("simulate missing payment event tables: %v", err)
	}
	// The fixture removes an older migration record while newer migrations remain applied.
	if err := goose.UpContext(context.Background(), testDatabase.SQL(), "sql", goose.WithAllowMissing()); err != nil {
		t.Fatalf("apply event-table repair migration: %v", err)
	}

	var repairedTableCount int
	if err := database.Raw(`SELECT count(*) FROM information_schema.tables
		WHERE table_schema = current_schema() AND table_name IN ('payment_events', 'payment_reconciliations')`).
		Scan(&repairedTableCount).Error; err != nil {
		t.Fatalf("check repaired payment event tables: %v", err)
	}
	if repairedTableCount != 2 {
		t.Fatalf("payment event table count = %d, want 2", repairedTableCount)
	}

	var repairedReferences int
	if err := database.Raw(`SELECT count(*) FROM pg_constraint
		WHERE contype = 'f' AND conrelid = to_regclass('payment_reconciliations')
		AND confrelid IN (to_regclass('payment_events'), to_regclass('orders'))`).
		Scan(&repairedReferences).Error; err != nil {
		t.Fatalf("check repaired reconciliation references: %v", err)
	}
	if repairedReferences != 2 {
		t.Fatalf("payment reconciliation foreign key count = %d, want 2", repairedReferences)
	}
}
