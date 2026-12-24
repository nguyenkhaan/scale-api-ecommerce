package main

import (
	"context"
	"errors"
	"io"
	"log"
	"os"
	"strings"
	"time"

	"cloudian/cloudian-scale/internal/cache"
	"cloudian/cloudian-scale/internal/ratelimit"
	"cloudian/cloudian-scale/internal/redisclient"

	"gorm.io/gorm"
)

// newScaling builds the optional Redis-backed catalog cache and rate limiter. Both are off unless enabled, and the
// API still starts when Redis is down: each feature then runs on its bounded fallback until Redis answers.
func newScaling(orm *gorm.DB) (*cache.CatalogCache, *ratelimit.Limiter, io.Closer, error) {
	cacheConfig, err := cache.LoadConfig()
	if err != nil {
		return nil, nil, nil, err
	}
	limitConfig, err := ratelimit.LoadConfig()
	if err != nil {
		return nil, nil, nil, err
	}
	if !cacheConfig.Enabled && !limitConfig.Enabled {
		return nil, nil, nil, nil
	}
	url := strings.TrimSpace(os.Getenv("REDIS_URL"))
	if url == "" {
		return nil, nil, nil, errors.New("REDIS_URL is required when CATALOG_CACHE_ENABLED or RATE_LIMIT_ENABLED is true")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	client, err := redisclient.Open(ctx, url, 100*time.Millisecond)
	if client == nil {
		return nil, nil, nil, err
	}
	if err != nil {
		log.Printf("starting without Redis for now: %v", err)
	}
	var catalogCache *cache.CatalogCache
	if cacheConfig.Enabled {
		catalogCache = cache.NewCatalogCache(client, orm, cacheConfig)
		log.Printf("catalog cache on: catalog ttl %s, flash sale ttl %s, fallback budget %d", cacheConfig.CatalogTTL, cacheConfig.FlashSaleTTL, cacheConfig.FallbackConcurrency)
	}
	var limiter *ratelimit.Limiter
	if limitConfig.Enabled {
		limiter = ratelimit.New(client, limitConfig)
		log.Printf("rate limit on for %d groups across %d instance(s)", len(limitConfig.Groups), limitConfig.Instances)
	}
	return catalogCache, limiter, client, nil
}
