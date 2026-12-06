// Package cache keeps public catalog reads in Redis (cache-aside, PERF-05). Only anonymous GETs whose response is
// the same for every visitor are cached; checkout, carts, orders and payments never read from it.
package cache

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync/atomic"
	"time"

	"cloudian/cloudian-scale/internal/httpserver/problem"

	"github.com/gin-gonic/gin"
	"github.com/redis/go-redis/v9"
	"gorm.io/gorm"
)

const versionKey = "catalog:version"

// breakerCooldown: after a Redis error, skip Redis for this long instead of paying its timeout on every request.
const breakerCooldown = time.Second

// route is one cacheable endpoint: its TTL and the only query parameters its handler reads. The key is built from
// those alone, so unknown parameters (?x=random) cannot mint new entries and bust the cache.
type route struct {
	ttl    time.Duration
	params []string
}

type CatalogCache struct {
	client *redis.Client
	// secondsToBoundary is the time to the next sale start or end on the database clock, nil when none is scheduled.
	secondsToBoundary func(context.Context) (*float64, error)
	routes            map[string]route
	fallback          chan struct{}
	openTill          atomic.Int64
}

func NewCatalogCache(client *redis.Client, db *gorm.DB, cfg Config) *CatalogCache {
	return &CatalogCache{
		client:            client,
		secondsToBoundary: saleBoundaryQuery(db),
		routes: map[string]route{
			"/api/products":                 {cfg.CatalogTTL, []string{"category_id", "cursor", "limit", "query"}},
			"/api/products/:productId":      {cfg.CatalogTTL, nil},
			"/api/categories":               {cfg.CatalogTTL, nil},
			"/api/flash-sales":              {cfg.FlashSaleTTL, []string{"cursor", "limit", "status"}},
			"/api/flash-sales/:flashSaleId": {cfg.FlashSaleTTL, nil},
		},
		fallback: make(chan struct{}, cfg.FallbackConcurrency),
	}
}

// Reads serves the cacheable public routes from Redis and lets every other request through untouched.
func (c *CatalogCache) Reads() gin.HandlerFunc {
	return func(ctx *gin.Context) {
		path := ctx.FullPath()
		spec, cacheable := c.routes[path]
		if !cacheable || ctx.Request.Method != http.MethodGet {
			ctx.Next()
			return
		}
		if c.isOpen() {
			c.bypass(ctx, path)
			return
		}
		// Detached from the client: a visitor leaving mid-request must not look like a Redis failure.
		redisCtx := context.WithoutCancel(ctx.Request.Context())
		version, err := c.client.Get(redisCtx, versionKey).Int64()
		if err != nil && !errors.Is(err, redis.Nil) {
			c.trip()
			c.bypass(ctx, path)
			return
		}
		key := fmt.Sprintf("catalog:%d:%s?%s", version, ctx.Request.URL.Path, canonicalQuery(ctx.Request.URL.Query(), spec.params))
		payload, err := c.client.Get(redisCtx, key).Bytes()
		switch {
		case err == nil:
			countCache(path, "hit")
			writeCached(ctx, payload)
		case errors.Is(err, redis.Nil):
			c.fill(ctx, path, key, spec.ttl)
		default:
			c.trip()
			c.bypass(ctx, path)
		}
	}
}

// fill runs the handler on a miss and stores a 200 response. The TTL is fixed before the handler reads, so an entry
// built just before a sale starts or ends can never outlive that moment.
func (c *CatalogCache) fill(ctx *gin.Context, path, key string, ttl time.Duration) {
	countCache(path, "miss")
	ctx.Header("X-Cache", "MISS")
	ttl, err := c.boundedTTL(ctx.Request.Context(), ttl)
	if err != nil || ttl < time.Second {
		ctx.Next() // too close to a boundary (or the boundary is unknown): serve without storing
		return
	}
	capture := &capturingWriter{ResponseWriter: ctx.Writer}
	ctx.Writer = capture
	ctx.Next()
	if capture.Status() != http.StatusOK {
		return
	}
	payload := append([]byte(capture.Header().Get("Content-Type")+"\n"), capture.body.Bytes()...)
	// Stored after the response, off the request path; a failed store only costs a later miss.
	go func() {
		storeCtx, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		if err := c.client.Set(storeCtx, key, payload, ttl).Err(); err != nil {
			countCache(path, "store_error")
			c.trip()
		}
	}()
}

// bypass reads from PostgreSQL while Redis is unavailable, within a per-instance budget; beyond it the read is
// refused (503) rather than turning a Redis outage into an unbounded load on the database.
func (c *CatalogCache) bypass(ctx *gin.Context, path string) {
	select {
	case c.fallback <- struct{}{}:
		defer func() { <-c.fallback }()
		countCache(path, "bypass")
		ctx.Header("X-Cache", "BYPASS")
		ctx.Next()
	default:
		countCache(path, "rejected")
		ctx.Header("Retry-After", "1")
		problem.Abort(ctx, http.StatusServiceUnavailable, problem.CodeServiceUnavailable, "The catalog is temporarily unavailable. Please retry shortly.")
	}
}

// boundedTTL caps the TTL at the next start or end of a scheduled sale.
func (c *CatalogCache) boundedTTL(ctx context.Context, ttl time.Duration) (time.Duration, error) {
	seconds, err := c.secondsToBoundary(ctx)
	if err != nil {
		return 0, err
	}
	if seconds != nil && time.Duration(*seconds*float64(time.Second)) < ttl {
		return time.Duration(*seconds * float64(time.Second)), nil
	}
	return ttl, nil
}

func saleBoundaryQuery(db *gorm.DB) func(context.Context) (*float64, error) {
	return func(ctx context.Context) (*float64, error) {
		var seconds *float64
		err := db.WithContext(ctx).Raw(`
			SELECT extract(epoch FROM least(
				min(starts_at) FILTER (WHERE starts_at > now()),
				min(ends_at) FILTER (WHERE ends_at > now())) - now())
			FROM flash_sale_campaigns WHERE status = 'scheduled'`).Scan(&seconds).Error
		return seconds, err
	}
}

// InvalidateOnAdminWrite bumps the catalog version after every successful admin change, so all instances stop
// serving entries built before it; reads within a TTL may still show quota moved by checkouts (display only).
func (c *CatalogCache) InvalidateOnAdminWrite() gin.HandlerFunc {
	return func(ctx *gin.Context) {
		ctx.Next()
		method := ctx.Request.Method
		if method == http.MethodGet || method == http.MethodHead || method == http.MethodOptions ||
			!strings.HasPrefix(ctx.Request.URL.Path, "/api/admin/") || ctx.Writer.Status() >= http.StatusBadRequest {
			return
		}
		bumpCtx, cancel := context.WithTimeout(context.Background(), time.Second)
		defer cancel()
		if err := c.client.Incr(bumpCtx, versionKey).Err(); err != nil {
			countCache("admin", "invalidate_error")
		}
	}
}

func (c *CatalogCache) isOpen() bool { return time.Now().UnixNano() < c.openTill.Load() }
func (c *CatalogCache) trip()        { c.openTill.Store(time.Now().Add(breakerCooldown).UnixNano()) }

// canonicalQuery keeps only the parameters the handler reads, in a stable order.
func canonicalQuery(values url.Values, allowed []string) string {
	kept := url.Values{}
	for _, name := range allowed {
		if value, ok := values[name]; ok {
			kept[name] = value
		}
	}
	return kept.Encode()
}

func writeCached(ctx *gin.Context, payload []byte) {
	contentType, body, _ := bytes.Cut(payload, []byte("\n"))
	ctx.Header("X-Cache", "HIT")
	ctx.Data(http.StatusOK, string(contentType), body)
	ctx.Abort()
}

type capturingWriter struct {
	gin.ResponseWriter
	body bytes.Buffer
}

func (w *capturingWriter) Write(data []byte) (int, error) {
	w.body.Write(data)
	return w.ResponseWriter.Write(data)
}

func (w *capturingWriter) WriteString(data string) (int, error) {
	w.body.WriteString(data)
	return w.ResponseWriter.WriteString(data)
}
