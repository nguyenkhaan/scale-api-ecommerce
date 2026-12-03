package config

import "testing"

func TestLoadUsesTestDatabaseURLInTestEnvironment(t *testing.T) {
	t.Setenv("ENV", "test")
	t.Setenv("DATABASE_URL", "postgres://dev-db")
	t.Setenv("TEST_DATABASE_URL", "postgres://test-db")

	applicationConfig, err := Load()
	if err != nil {
		t.Fatalf("Load() returned an unexpected error: %v", err)
	}
	if applicationConfig.DatabaseUrl != "postgres://test-db" {
		t.Fatalf("DatabaseUrl = %q, want test database URL", applicationConfig.DatabaseUrl)
	}
}

func TestLoadDoesNotFallBackToDevelopmentDatabaseInTestEnvironment(t *testing.T) {
	t.Setenv("ENV", "test")
	t.Setenv("DATABASE_URL", "postgres://dev-db")
	t.Setenv("TEST_DATABASE_URL", "")

	if _, err := Load(); err == nil {
		t.Fatal("Load() error = nil, want missing TEST_DATABASE_URL to fail closed")
	}
}
