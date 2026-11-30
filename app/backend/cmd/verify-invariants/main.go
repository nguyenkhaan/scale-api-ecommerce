// Command verify-invariants runs the INV-01..INV-12 oracles against DATABASE_URL and exits non-zero on any
// violation. It only reads, so it is safe on any environment; run it after load or fault tests have quiesced.
//
//	go run ./cmd/verify-invariants            # every oracle
//	go run ./cmd/verify-invariants INV-02 INV-12
package main

import (
	"context"
	"fmt"
	"io"
	"log"
	"os"
	"slices"
	"strings"
	"time"

	"cloudian/cloudian-scale/internal/config"
	"cloudian/cloudian-scale/internal/database"
	"cloudian/cloudian-scale/internal/verification"
)

const commandTimeout = 2 * time.Minute

func main() {
	violated, err := run(os.Stdout, os.Args[1:])
	if err != nil {
		log.Fatal(err)
	}
	if violated {
		os.Exit(1)
	}
}

func run(out io.Writer, ids []string) (bool, error) {
	applicationConfig, err := config.Load()
	if err != nil {
		return false, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), commandTimeout)
	defer cancel()
	postgres, err := database.Open(ctx, applicationConfig.DatabaseUrl)
	if err != nil {
		return false, err
	}
	defer postgres.Close()

	violations, err := verification.Check(ctx, postgres.ORM(), ids...)
	if err != nil {
		return false, err
	}
	failed := make(map[string]verification.Violation, len(violations))
	for _, violation := range violations {
		failed[violation.ID] = violation
	}
	for _, oracle := range verification.Oracles() {
		if len(ids) > 0 && !slices.Contains(ids, oracle.ID) {
			continue
		}
		violation, isFailed := failed[oracle.ID]
		if !isFailed {
			fmt.Fprintf(out, "PASS %s  %s\n", oracle.ID, oracle.Rule)
			continue
		}
		fmt.Fprintf(out, "FAIL %s  %s\n     first offenders: %s\n",
			oracle.ID, oracle.Rule, strings.Join(violation.Offenders, ", "))
	}
	fmt.Fprintf(out, "%d invariant(s) violated\n", len(violations))
	return len(violations) > 0, nil
}
