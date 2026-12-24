package order

import (
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestLoadCheckoutTimeoutsDefaultsAndOverrides(t *testing.T) {
	t.Setenv("CHECKOUT_IDEMPOTENCY_LOCK_TIMEOUT", "")
	t.Setenv("CHECKOUT_LOCK_TIMEOUT", "")
	t.Setenv("CHECKOUT_STATEMENT_TIMEOUT", "")
	defaults := loadCheckoutTimeouts()
	if defaults.IdempotencyLockTimeout != DefaultCheckoutIdempotencyLockTimeout ||
		defaults.LockTimeout != DefaultCheckoutLockTimeout ||
		defaults.StatementTimeout != DefaultCheckoutStatementTimeout {
		t.Fatalf("unexpected default timeouts: %+v", defaults)
	}

	t.Setenv("CHECKOUT_IDEMPOTENCY_LOCK_TIMEOUT", "500ms")
	t.Setenv("CHECKOUT_LOCK_TIMEOUT", "1500ms")
	t.Setenv("CHECKOUT_STATEMENT_TIMEOUT", "4s")
	custom := loadCheckoutTimeouts()
	if custom.IdempotencyLockTimeout != 500*time.Millisecond ||
		custom.LockTimeout != 1500*time.Millisecond ||
		custom.StatementTimeout != 4*time.Second {
		t.Fatalf("unexpected custom timeouts: %+v", custom)
	}

	t.Setenv("CHECKOUT_LOCK_TIMEOUT", "-2s")
	invalid := loadCheckoutTimeouts()
	if invalid.LockTimeout != DefaultCheckoutLockTimeout {
		t.Fatalf("invalid lock timeout = %s, want default %s", invalid.LockTimeout, DefaultCheckoutLockTimeout)
	}
}

func TestCheckoutTimeoutErrorMatchers(t *testing.T) {
	lockErr := fmt.Errorf("lock checkout inventory: %w", &pgconn.PgError{Code: "55P03"})
	stmtErr := fmt.Errorf("lock checkout inventory: %w", &pgconn.PgError{Code: "57014"})
	otherErr := errors.New("other")

	if !isLockNotAvailable(lockErr) || isLockNotAvailable(stmtErr) || isLockNotAvailable(otherErr) {
		t.Fatalf("isLockNotAvailable misclassified errors")
	}
	if !isQueryCanceled(stmtErr) || isQueryCanceled(lockErr) || isQueryCanceled(otherErr) {
		t.Fatalf("isQueryCanceled misclassified errors")
	}
}
