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

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/stdlib"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"cloudian/cloudian-scale/internal/migration"
)

const DefaultStatementTimeout = 15 * time.Second

type Database struct {
	orm  *gorm.DB
	pool *sql.DB
}

func Open(
	ctx context.Context, connectionString string,
) (*Database, error) {
	pgxConfig, err := parsePGXConfig(connectionString, loadStatementTimeout())
	if err != nil {
		return nil, fmt.Errorf("parse PostgreSQL DSN: %w", err)
	}
	pool := stdlib.OpenDB(*pgxConfig)
	configurePool(pool)

	orm, err := gorm.Open(
		postgres.New(postgres.Config{
			Conn:                 pool,
			PreferSimpleProtocol: true,
		}),
		&gorm.Config{
			DisableAutomaticPing: true,
			TranslateError:       true,
			Logger:               newQueryLogger(),
		},
	)
	if err != nil {
		pool.Close()
		return nil, fmt.Errorf("open PostgreSQL with GORM: %w", err)
	}

	if err := pool.PingContext(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("ping PostgreSQL: %w", err)
	}
	return &Database{
		orm:  orm,
		pool: pool,
	}, nil
}

// parsePGXConfig parses either URL or keyword/value DSNs and enforces a finite default statement_timeout
// unless the DSN explicitly provides one. Simple protocol matches the existing GORM configuration.
func parsePGXConfig(connectionString string, defaultStatementTimeout time.Duration) (*pgx.ConnConfig, error) {
	cfg, err := pgx.ParseConfig(connectionString)
	if err != nil {
		return nil, err
	}
	cfg.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	if cfg.RuntimeParams == nil {
		cfg.RuntimeParams = make(map[string]string)
	}
	if _, exists := cfg.RuntimeParams["statement_timeout"]; !exists && defaultStatementTimeout > 0 {
		cfg.RuntimeParams["statement_timeout"] = strconv.FormatInt(defaultStatementTimeout.Milliseconds(), 10)
	}
	return cfg, nil
}

func loadStatementTimeout() time.Duration {
	raw := strings.TrimSpace(os.Getenv("DB_STATEMENT_TIMEOUT"))
	if raw == "" {
		return DefaultStatementTimeout
	}
	value, err := time.ParseDuration(raw)
	if err != nil || value <= 0 {
		log.Printf("ignoring DB_STATEMENT_TIMEOUT=%q: want a positive duration, using %s", raw, DefaultStatementTimeout)
		return DefaultStatementTimeout
	}
	return value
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

func (database *Database) CheckSchema(ctx context.Context) error {
	_, err := migration.CheckAPISchema(ctx, database.pool)
	return err
}

func (database *Database) Close() error {
	return database.pool.Close()
}
