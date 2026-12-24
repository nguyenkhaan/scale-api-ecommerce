package main

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"testing"
	"time"
)

func TestServeHTTPWaitsForInFlightRequestAndRejectsNewConnections(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	addr := listener.Addr().String()

	started := make(chan struct{})
	release := make(chan struct{})
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		close(started)
		<-release
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("completed"))
	})

	ctx, cancel := context.WithCancel(context.Background())
	serverDone := make(chan error, 1)
	go func() {
		serverDone <- serveHTTP(ctx, listener, handler, 2*time.Second)
	}()

	client := &http.Client{Timeout: 3 * time.Second}
	respCh := make(chan *http.Response, 1)
	errCh := make(chan error, 1)
	go func() {
		resp, reqErr := client.Get("http://" + addr + "/slow")
		if reqErr != nil {
			errCh <- reqErr
			return
		}
		respCh <- resp
	}()

	<-started
	// Trigger graceful shutdown while the in-flight request is still running.
	cancel()

	// Wait briefly for Shutdown to close the listening socket, then confirm new connections are refused.
	deadline := time.Now().Add(1 * time.Second)
	rejected := false
	for time.Now().Before(deadline) {
		conn, dialErr := net.DialTimeout("tcp", addr, 100*time.Millisecond)
		if dialErr != nil {
			rejected = true
			break
		}
		_ = conn.Close()
		time.Sleep(10 * time.Millisecond)
	}
	if !rejected {
		t.Fatalf("expected listening socket to stop accepting new connections during shutdown")
	}

	// Let the in-flight request finish.
	close(release)

	select {
	case reqErr := <-errCh:
		t.Fatalf("in-flight request failed: %v", reqErr)
	case resp := <-respCh:
		defer resp.Body.Close()
		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != http.StatusOK || string(body) != "completed" {
			t.Fatalf("in-flight response = %d %q, want 200 \"completed\"", resp.StatusCode, string(body))
		}
	case <-time.After(2 * time.Second):
		t.Fatalf("timed out waiting for in-flight request")
	}

	if err := <-serverDone; err != nil {
		t.Fatalf("serveHTTP returned error: %v", err)
	}
}

func TestServeHTTPExitsWithinShutdownTimeout(t *testing.T) {
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	addr := listener.Addr().String()

	started := make(chan struct{})
	release := make(chan struct{})
	defer close(release)
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		close(started)
		<-release
	})

	ctx, cancel := context.WithCancel(context.Background())
	serverDone := make(chan error, 1)
	go func() {
		serverDone <- serveHTTP(ctx, listener, handler, 100*time.Millisecond)
	}()

	go func() {
		resp, reqErr := (&http.Client{Timeout: 2 * time.Second}).Get("http://" + addr + "/stuck")
		if reqErr == nil {
			_ = resp.Body.Close()
		}
	}()

	<-started
	start := time.Now()
	cancel()

	err = <-serverDone
	elapsed := time.Since(start)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("serveHTTP error = %v, want context.DeadlineExceeded", err)
	}
	if elapsed > 1*time.Second {
		t.Fatalf("shutdown took %s, expected bounded exit near 100ms", elapsed)
	}
}

func TestLoadShutdownTimeout(t *testing.T) {
	t.Setenv("SHUTDOWN_TIMEOUT", "")
	if got := loadShutdownTimeout(); got != defaultShutdownTimeout {
		t.Fatalf("default = %s, want %s", got, defaultShutdownTimeout)
	}
	t.Setenv("SHUTDOWN_TIMEOUT", "5s")
	if got := loadShutdownTimeout(); got != 5*time.Second {
		t.Fatalf("override = %s, want 5s", got)
	}
	t.Setenv("SHUTDOWN_TIMEOUT", "not-a-duration")
	if got := loadShutdownTimeout(); got != defaultShutdownTimeout {
		t.Fatalf("invalid = %s, want %s", got, defaultShutdownTimeout)
	}
}
