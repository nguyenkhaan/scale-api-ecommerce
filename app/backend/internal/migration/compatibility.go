package migration

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
)

// MinRequiredSchemaVersion is the minimum goose migration version required by this API build.
// Newer forward-compatible versions (>= MinRequiredSchemaVersion) are accepted.
const MinRequiredSchemaVersion int64 = 15

// RequiredTables lists the core tables this API build depends on at runtime.
var RequiredTables = []string{
	"users",
	"sessions",
	"products",
	"skus",
	"inventories",
	"inventory_adjustments",
	"carts",
	"cart_items",
	"orders",
	"order_items",
	"inventory_reservations",
	"idempotency_records",
	"payment_sessions",
	"payment_events",
	"outbox_events",
	"notifications",
}

var ErrSchemaIncompatible = errors.New("database schema is incompatible with this API version")

type SchemaStatus struct {
	CurrentVersion     int64
	MinRequiredVersion int64
	MissingTables      []string
}

func (s SchemaStatus) Compatible() bool {
	return s.CurrentVersion >= s.MinRequiredVersion && len(s.MissingTables) == 0
}

// CheckAPISchema verifies read-only that the connected database satisfies this API build's minimum
// migration version and required tables. It never applies migrations.
func CheckAPISchema(ctx context.Context, db *sql.DB) (SchemaStatus, error) {
	return CheckSchemaCompatibility(ctx, db, MinRequiredSchemaVersion, RequiredTables)
}

func CheckSchemaCompatibility(ctx context.Context, db *sql.DB, minVersion int64, requiredTables []string) (SchemaStatus, error) {
	status := SchemaStatus{MinRequiredVersion: minVersion}
	if db == nil {
		return status, fmt.Errorf("%w: database handle is nil", ErrSchemaIncompatible)
	}

	var versionTable sql.NullString
	if err := db.QueryRowContext(ctx, `SELECT to_regclass('goose_db_version')::text`).Scan(&versionTable); err != nil {
		return status, fmt.Errorf("check goose_db_version table: %w", err)
	}
	if !versionTable.Valid || versionTable.String == "" {
		return status, fmt.Errorf("%w: goose_db_version table is missing (migrations not applied)", ErrSchemaIncompatible)
	}

	var currentVersion sql.NullInt64
	if err := db.QueryRowContext(ctx, `SELECT MAX(version_id) FROM goose_db_version WHERE is_applied = true`).Scan(&currentVersion); err != nil {
		return status, fmt.Errorf("read current schema version: %w", err)
	}
	if currentVersion.Valid {
		status.CurrentVersion = currentVersion.Int64
	}

	for _, table := range requiredTables {
		var reg sql.NullString
		if err := db.QueryRowContext(ctx, `SELECT to_regclass($1)::text`, table).Scan(&reg); err != nil {
			return status, fmt.Errorf("check table %s: %w", table, err)
		}
		if !reg.Valid || reg.String == "" {
			status.MissingTables = append(status.MissingTables, table)
		}
	}

	return status, evaluateSchemaStatus(status)
}

func evaluateSchemaStatus(status SchemaStatus) error {
	var reasons []string
	if status.CurrentVersion < status.MinRequiredVersion {
		reasons = append(reasons, fmt.Sprintf("version %d < required minimum %d", status.CurrentVersion, status.MinRequiredVersion))
	}
	if len(status.MissingTables) > 0 {
		reasons = append(reasons, fmt.Sprintf("missing tables: %s", strings.Join(status.MissingTables, ", ")))
	}
	if len(reasons) > 0 {
		return fmt.Errorf("%w: %s", ErrSchemaIncompatible, strings.Join(reasons, "; "))
	}
	return nil
}
