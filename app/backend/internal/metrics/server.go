// Package metrics serves the process's Prometheus registry on its own internal listener, so /metrics is never
// reachable through the public API port or the gateway. Collectors are declared next to the code they measure.
package metrics

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/collectors"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

// Start listens on addr and serves GET /metrics until ctx ends; it returns the bound address. An empty addr
// disables metrics and returns "". When database is not nil its pool stats (open, in use, wait count and wait
// time) are exported too, since pool waits are the first thing to read when checkout latency grows.
func Start(ctx context.Context, addr string, database *sql.DB) (string, error) {
	addr = strings.TrimSpace(addr)
	if addr == "" {
		return "", nil
	}
	if database != nil {
		if err := prometheus.Register(collectors.NewDBStatsCollector(database, "salescale")); err != nil {
			return "", fmt.Errorf("register database pool metrics: %w", err)
		}
	}
	listener, err := net.Listen("tcp", addr)
	if err != nil {
		return "", fmt.Errorf("listen for metrics on %s: %w", addr, err)
	}
	mux := http.NewServeMux()
	mux.Handle("GET /metrics", promhttp.Handler())
	server := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	go func() {
		if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("metrics server stopped", "error", err)
		}
	}()
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = server.Shutdown(shutdown)
	}()
	return listener.Addr().String(), nil
}
