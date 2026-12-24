package database

import (
	"testing"
	"time"
)

func TestParsePGXConfigAppliesDefaultStatementTimeout(t *testing.T) {
	cfg, err := parsePGXConfig("postgres://user:pass@localhost:5432/salescale?sslmode=disable", 15*time.Second)
	if err != nil {
		t.Fatalf("parsePGXConfig failed: %v", err)
	}
	if got := cfg.RuntimeParams["statement_timeout"]; got != "15000" {
		t.Fatalf("statement_timeout = %q, want 15000", got)
	}
}

func TestParsePGXConfigPreservesExplicitStatementTimeout(t *testing.T) {
	cfg, err := parsePGXConfig("postgres://user:pass@localhost:5432/salescale?sslmode=disable&statement_timeout=7500", 15*time.Second)
	if err != nil {
		t.Fatalf("parsePGXConfig failed: %v", err)
	}
	if got := cfg.RuntimeParams["statement_timeout"]; got != "7500" {
		t.Fatalf("statement_timeout = %q, want 7500", got)
	}
}

func TestLoadStatementTimeoutEnvParsing(t *testing.T) {
	t.Setenv("DB_STATEMENT_TIMEOUT", "8s")
	if got := loadStatementTimeout(); got != 8*time.Second {
		t.Fatalf("loadStatementTimeout = %s, want 8s", got)
	}

	t.Setenv("DB_STATEMENT_TIMEOUT", "invalid")
	if got := loadStatementTimeout(); got != DefaultStatementTimeout {
		t.Fatalf("loadStatementTimeout invalid = %s, want %s", got, DefaultStatementTimeout)
	}
}
