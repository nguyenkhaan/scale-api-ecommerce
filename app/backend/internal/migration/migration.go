/*
cd app/backend
go run ./cmd/migrate status
go run ./cmd/migrate up
*/
package migration

import (
	"context"
	"database/sql"
	"embed"
	"errors"
	"fmt"
	"strings"

	"github.com/pressly/goose/v3"
)

const (
	CommandStatus = "status"
	CommandUp     = "up"
	migrationDir  = "sql"
)

// Go embeded la 1 compiler directive dac biet, no giong file migration co the nap tat ca cac file *.sql tu thu muc sql/
//
//go:embed sql/*.sql
var migrationFiles embed.FS

func Run(ctx context.Context, database *sql.DB, command string) error {
	if command != CommandUp && command != CommandStatus {
		return fmt.Errorf("unsupported migration command %q", command)
	}
	if database == nil {
		return errors.New("migration database is required")
	}
	if err := configureGoose(); err != nil {
		return err
	}
	if err := goose.RunContext(ctx, command, database, migrationDir); err != nil {
		return fmt.Errorf("run migration command %q: %w", command, err)
	}
	return nil
}

// UpTo applies migrations up to and including version. Repair migrations are tested from that older state, the
// way a real database that stopped there would meet them.
func UpTo(ctx context.Context, database *sql.DB, version int64) error {
	if database == nil {
		return errors.New("migration database is required")
	}
	if err := configureGoose(); err != nil {
		return err
	}
	if err := goose.UpToContext(ctx, database, migrationDir, version); err != nil {
		return fmt.Errorf("migrate up to %d: %w", version, err)
	}
	return nil
}

func Reset(ctx context.Context, database *sql.DB, environment, confirmation string) error {
	if !CanResetDatabase(environment, confirmation) {
		return errors.New("database reset requires ENV=test and ALLOW_DATABASE_RESET=true")
	}
	if database == nil {
		return errors.New("migration database is required")
	}
	if err := configureGoose(); err != nil {
		return err
	}
	if err := goose.RunContext(ctx, "reset", database, migrationDir); err != nil {
		return fmt.Errorf("reset test database: %w", err)
	}
	return nil
}

func CanResetDatabase(environment, confirmation string) bool {
	return strings.EqualFold(strings.TrimSpace(environment), "test") &&
		strings.EqualFold(strings.TrimSpace(confirmation), "true")
}

func configureGoose() error {
	goose.SetBaseFS(migrationFiles)
	if err := goose.SetDialect("postgres"); err != nil {
		return fmt.Errorf("configure PostgreSQL migrations: %w", err)
	}
	return nil
}
