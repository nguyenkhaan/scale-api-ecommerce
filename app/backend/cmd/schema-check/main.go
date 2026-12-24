package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"cloudian/cloudian-scale/internal/config"
	"cloudian/cloudian-scale/internal/database"
	"cloudian/cloudian-scale/internal/migration"
)

// schema-check verifies read-only that the target PostgreSQL database satisfies this API release's
// minimum schema version and required tables without applying any migrations.
func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	db, err := database.Open(ctx, cfg.DatabaseUrl)
	if err != nil {
		return err
	}
	defer db.Close()

	status, err := migration.CheckAPISchema(ctx, db.SQL())
	if err != nil {
		return fmt.Errorf("schema check failed (current=%d, min_required=%d): %w",
			status.CurrentVersion, status.MinRequiredVersion, err)
	}
	fmt.Printf("schema compatible: current_version=%d (min_required=%d, tables_verified=%d)\n",
		status.CurrentVersion, status.MinRequiredVersion, len(migration.RequiredTables))
	return nil
}
