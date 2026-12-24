package backend_test

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"cloudian/cloudian-scale/internal/httpserver/middleware"
	"cloudian/cloudian-scale/internal/module/health"
	"github.com/gin-gonic/gin"
)

type databasePingerStub struct {
	err error
}

func (stub databasePingerStub) Ping(context.Context) error {
	return stub.err
}

func TestLivenessEndpoint(t *testing.T) {
	router := newHealthRouter(databasePingerStub{})
	response := performRequest(router, "/api/health/liveness")

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
	}
	if response.Header().Get(middleware.RequestIdHeader) == "" {
		t.Fatal("response is missing X-Request-ID")
	}
}

func TestReadinessEndpointWhenDatabaseIsAvailable(t *testing.T) {
	router := newHealthRouter(databasePingerStub{})
	response := performRequest(router, "/api/health/ready")

	if response.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusOK)
	}
	if body := response.Body.String(); body != `{"status":"service up"}` {
		t.Errorf("body = %q, want service-up response", body)
	}
}

func TestReadinessEndpointWhenDatabaseIsUnavailable(t *testing.T) {
	router := newHealthRouter(databasePingerStub{err: errors.New("database unavailable")})
	response := performRequest(router, "/api/health/ready")

	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want %d", response.Code, http.StatusServiceUnavailable)
	}
	if body := response.Body.String(); body != `{"status":"service down"}` {
		t.Errorf("body = %q, want service-down response", body)
	}
}

type databaseSchemaStub struct {
	pingErr   error
	schemaErr error
}

func (stub databaseSchemaStub) Ping(context.Context) error {
	return stub.pingErr
}

func (stub databaseSchemaStub) CheckSchema(context.Context) error {
	return stub.schemaErr
}

func TestReadinessEndpointWhenSchemaIsIncompatible(t *testing.T) {
	router := newHealthRouter(databaseSchemaStub{schemaErr: errors.New("version 14 < 15")})

	liveness := performRequest(router, "/api/health/liveness")
	if liveness.Code != http.StatusOK {
		t.Fatalf("liveness status = %d, want %d even when schema is incompatible", liveness.Code, http.StatusOK)
	}

	readiness := performRequest(router, "/api/health/ready")
	if readiness.Code != http.StatusServiceUnavailable {
		t.Fatalf("readiness status = %d, want %d", readiness.Code, http.StatusServiceUnavailable)
	}
	if body := readiness.Body.String(); body != `{"reason":"schema_incompatible","status":"service down"}` {
		t.Errorf("body = %q, want schema_incompatible response", body)
	}
}

func TestReadinessEndpointWhenSchemaIsCompatible(t *testing.T) {
	router := newHealthRouter(databaseSchemaStub{})
	readiness := performRequest(router, "/api/health/ready")

	if readiness.Code != http.StatusOK {
		t.Fatalf("readiness status = %d, want %d", readiness.Code, http.StatusOK)
	}
	if body := readiness.Body.String(); body != `{"status":"service up"}` {
		t.Errorf("body = %q, want service-up response", body)
	}
}

func newHealthRouter(database health.DatabasePinger) *gin.Engine {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.Use(middleware.RequestIDMiddleware(), gin.Recovery())
	health.RegisterRoutes(router.Group("/api"), database)
	return router
}

func performRequest(router http.Handler, path string) *httptest.ResponseRecorder {
	request := httptest.NewRequest(http.MethodGet, path, nil)
	response := httptest.NewRecorder()
	router.ServeHTTP(response, request)
	return response
}
