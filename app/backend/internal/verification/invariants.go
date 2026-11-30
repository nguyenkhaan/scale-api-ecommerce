// Package verification proves the PRD invariants INV-01..INV-12 directly against PostgreSQL state.
// Every oracle is a read-only query that returns the rows breaking its rule, so an empty result is the proof.
// Run it only on a quiesced system: in-flight transactions are invisible to the snapshot, not reconciled.
package verification

import (
	"context"
	"database/sql"
	"fmt"

	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// maxOffenders bounds how many offending rows one oracle reports; the first rows are enough to debug.
const maxOffenders = 20

// Oracle is one invariant check. Its query yields a text column named offender per violating row.
type Oracle struct {
	ID    string
	Rule  string
	query string
}

// Violation lists the first offending rows of one oracle.
type Violation struct {
	ID        string
	Rule      string
	Offenders []string
}

// Oracles returns every oracle in invariant order.
func Oracles() []Oracle {
	return append([]Oracle(nil), oracles...)
}

// Check runs the oracles with the given IDs (all of them when none is given) inside one read-only
// REPEATABLE READ transaction, so every oracle sees the same snapshot.
func Check(ctx context.Context, db *gorm.DB, ids ...string) ([]Violation, error) {
	selected, err := selectOracles(ids)
	if err != nil {
		return nil, err
	}
	var violations []Violation
	// Full-table oracles are slow by design; keep them out of the slow-query log. Errors are still returned.
	quiet := db.Session(&gorm.Session{Logger: logger.Discard}).WithContext(ctx)
	err = quiet.Transaction(func(tx *gorm.DB) error {
		for _, oracle := range selected {
			var offenders []string
			if err := tx.Raw(
				`SELECT offender FROM (`+oracle.query+`) found ORDER BY offender LIMIT ?`, maxOffenders,
			).Scan(&offenders).Error; err != nil {
				return fmt.Errorf("run %s oracle: %w", oracle.ID, err)
			}
			if len(offenders) > 0 {
				violations = append(violations, Violation{ID: oracle.ID, Rule: oracle.Rule, Offenders: offenders})
			}
		}
		return nil
	}, &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
	if err != nil {
		return nil, err
	}
	return violations, nil
}

func selectOracles(ids []string) ([]Oracle, error) {
	if len(ids) == 0 {
		return oracles, nil
	}
	byID := make(map[string]Oracle, len(oracles))
	for _, oracle := range oracles {
		byID[oracle.ID] = oracle
	}
	selected := make([]Oracle, 0, len(ids))
	for _, id := range ids {
		oracle, ok := byID[id]
		if !ok {
			return nil, fmt.Errorf("unknown invariant oracle %q", id)
		}
		selected = append(selected, oracle)
	}
	return selected, nil
}
