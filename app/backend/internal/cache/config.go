package cache

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config controls the public catalog cache (PERF-05). Every value is published with a benchmark run.
type Config struct {
	Enabled bool
	// CatalogTTL applies to products and categories; FlashSaleTTL to the sale listing, whose quota moves quickly.
	// Both are capped at the next sale start or end, so a cached offer never outlives its window.
	CatalogTTL   time.Duration
	FlashSaleTTL time.Duration
	// FallbackConcurrency bounds how many cache-bypassing reads one instance sends to PostgreSQL while Redis is
	// unavailable; beyond it a read gets 503 SERVICE_UNAVAILABLE instead of piling onto the database.
	FallbackConcurrency int
}

func LoadConfig() (Config, error) {
	cfg := Config{CatalogTTL: 30 * time.Second, FlashSaleTTL: 5 * time.Second, FallbackConcurrency: 8}
	enabled, err := strconv.ParseBool(envOr("CATALOG_CACHE_ENABLED", "false"))
	if err != nil {
		return cfg, fmt.Errorf("CATALOG_CACHE_ENABLED: %w", err)
	}
	cfg.Enabled = enabled
	for _, setting := range []struct {
		name   string
		target *time.Duration
	}{{"CATALOG_CACHE_TTL", &cfg.CatalogTTL}, {"FLASH_SALE_CACHE_TTL", &cfg.FlashSaleTTL}} {
		raw := os.Getenv(setting.name)
		if strings.TrimSpace(raw) == "" {
			continue
		}
		value, err := time.ParseDuration(strings.TrimSpace(raw))
		if err != nil || value < time.Second || value > time.Hour {
			return cfg, fmt.Errorf("%s=%q: want a duration from 1s to 1h", setting.name, raw)
		}
		*setting.target = value
	}
	if raw := strings.TrimSpace(os.Getenv("CATALOG_CACHE_FALLBACK_CONCURRENCY")); raw != "" {
		value, err := strconv.Atoi(raw)
		if err != nil || value < 1 || value > 1000 {
			return cfg, fmt.Errorf("CATALOG_CACHE_FALLBACK_CONCURRENCY=%q: want 1 to 1000", raw)
		}
		cfg.FallbackConcurrency = value
	}
	return cfg, nil
}

func envOr(name, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(name)); value != "" {
		return value
	}
	return fallback
}
