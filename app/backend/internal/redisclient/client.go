// Package redisclient opens the Redis connection shared by the catalog cache and the rate limiter. Redis only speeds
// up public reads and counts requests; PostgreSQL stays the authority for prices, stock, quota and orders.
package redisclient

import (
	"context"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

// Open parses a redis:// URL and applies short timeouts: when Redis is slow or down, callers must fail fast and take
// their bounded fallback instead of holding a request (and a database connection) while Redis times out.
func Open(ctx context.Context, url string, timeout time.Duration) (*redis.Client, error) {
	options, err := redis.ParseURL(url)
	if err != nil {
		return nil, fmt.Errorf("parse REDIS_URL: %w", err)
	}
	options.DialTimeout = timeout * 2
	options.ReadTimeout = timeout
	options.WriteTimeout = timeout
	options.PoolTimeout = timeout
	options.MaxRetries = -1 // go-redis: 0 means the default 3 retries; only a negative value disables them
	client := redis.NewClient(options)
	if err := client.Ping(ctx).Err(); err != nil {
		// Not fatal: the API starts without Redis and uses its fallbacks until Redis answers.
		return client, fmt.Errorf("ping redis: %w", err)
	}
	return client, nil
}
