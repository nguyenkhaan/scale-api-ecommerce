package database

import (
	"context"
	"database/sql"
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

type Database struct {
	orm  *gorm.DB
	pool *sql.DB
}

func Open(
	ctx context.Context, connectionString string,
) (*Database, error) {
	orm, err := gorm.Open(
		postgres.New(postgres.Config{
			DSN:                  connectionString,
			PreferSimpleProtocol: true,
		}),
		&gorm.Config{
			DisableAutomaticPing: true,
			TranslateError:       true,
			Logger:               newQueryLogger(),
		},
	)
	if err != nil {
		return nil, fmt.Errorf("open Neon PostgreSQL with GORM: %w", err)
	}
	pool, err := orm.DB()
	if err != nil {
		return nil, fmt.Errorf("get SQL connection pool: %w", err)
	}
	configurePool(pool)

	if err := pool.PingContext(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping Neon PostgreSQL: %w", err)
	}
	return &Database{
		orm:  orm,
		pool: pool,
	}, nil
}

// newQueryLogger logs failed and slow statements without their bound values, so emails, password hashes
// and token hashes never reach the logs. Missing rows are expected (unknown emails) and are not logged.
func newQueryLogger() logger.Interface {
	return logger.New(log.New(os.Stdout, "", log.LstdFlags), logger.Config{
		SlowThreshold:             200 * time.Millisecond,
		LogLevel:                  logger.Warn,
		IgnoreRecordNotFoundError: true,
		ParameterizedQueries:      true,
	})
}

// configurePool bounds the per-process pool. DB_MAX_OPEN_CONNS and DB_MAX_IDLE_CONNS let a benchmark publish
// and vary it; the database sees the sum over every API instance and worker, so keep that sum under max_connections.
func configurePool(pool *sql.DB) {
	maxOpen := positiveEnvInt("DB_MAX_OPEN_CONNS", 10)
	pool.SetMaxOpenConns(maxOpen)
	pool.SetMaxIdleConns(min(positiveEnvInt("DB_MAX_IDLE_CONNS", 2), maxOpen))
	pool.SetConnMaxIdleTime(5 * time.Minute)
	pool.SetConnMaxLifetime(30 * time.Minute)
}

// positiveEnvInt reads a positive integer setting; a missing or invalid value keeps the default, and an invalid
// one is logged so a typo in a benchmark config is visible instead of silently ignored.
func positiveEnvInt(name string, fallback int) int {
	raw := strings.TrimSpace(os.Getenv(name))
	if raw == "" {
		return fallback
	}
	value, err := strconv.Atoi(raw)
	if err != nil || value < 1 {
		log.Printf("ignoring %s=%q: want a positive integer, using %d", name, raw, fallback)
		return fallback
	}
	return value
}

func (database *Database) ORM() *gorm.DB {
	return database.orm
}

func (database *Database) SQL() *sql.DB {
	return database.pool
}

func (database *Database) Ping(ctx context.Context) error {
	return database.pool.PingContext(ctx)
}

func (database *Database) Close() error {
	return database.pool.Close()
}
