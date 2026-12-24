package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"strings"
	"time"
)

const defaultShutdownTimeout = 15 * time.Second

func loadShutdownTimeout() time.Duration {
	raw := strings.TrimSpace(os.Getenv("SHUTDOWN_TIMEOUT"))
	if raw == "" {
		return defaultShutdownTimeout
	}
	value, err := time.ParseDuration(raw)
	if err != nil || value <= 0 {
		log.Printf("ignoring SHUTDOWN_TIMEOUT=%q: want a positive duration, using %s", raw, defaultShutdownTimeout)
		return defaultShutdownTimeout
	}
	return value
}

// serveHTTP serves traffic on listener until ctx is cancelled (SIGINT/SIGTERM), then stops accepting
// new connections and waits up to shutdownTimeout for in-flight requests to complete before returning.
func serveHTTP(ctx context.Context, listener net.Listener, handler http.Handler, shutdownTimeout time.Duration) error {
	server := &http.Server{
		Handler:           handler,
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	serveErr := make(chan error, 1)
	go func() {
		err := server.Serve(listener)
		if err != nil && !errors.Is(err, http.ErrServerClosed) {
			serveErr <- err
			return
		}
		serveErr <- nil
	}()

	select {
	case err := <-serveErr:
		return err
	case <-ctx.Done():
		log.Printf("api shutting down (timeout=%s)...", shutdownTimeout)
		shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
		defer cancel()
		shutdownErr := server.Shutdown(shutdownCtx)
		if err := <-serveErr; err != nil && shutdownErr == nil {
			return err
		}
		if shutdownErr != nil {
			return fmt.Errorf("graceful shutdown: %w", shutdownErr)
		}
		return nil
	}
}
