// Package ratelimit rejects requests early by route group (PERF-06). Counting happens in Redis (GCRA), so a budget
// is shared by every API instance instead of multiplying with them. A rejected request never reaches a handler, so
// it reserves nothing and a retry with the same idempotency key stays safe (TEST-23).
package ratelimit

import (
	"context"
	"math"
	"net/http"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"cloudian/cloudian-scale/internal/httpserver/problem"

	"github.com/gin-gonic/gin"
	"github.com/go-redis/redis_rate/v10"
	"github.com/redis/go-redis/v9"
	"golang.org/x/time/rate"
)

const breakerCooldown = time.Second

type Limiter struct {
	cfg      Config
	redis    *redis_rate.Limiter
	local    sync.Map // Group -> *rate.Limiter, Total budgets only, used while Redis is unavailable
	openTill atomic.Int64
}

func New(client *redis.Client, cfg Config) *Limiter {
	return &Limiter{cfg: cfg, redis: redis_rate.NewLimiter(client)}
}

func (l *Limiter) Middleware() gin.HandlerFunc {
	return func(ctx *gin.Context) {
		group, ok := groupOf(ctx)
		rules, limited := l.cfg.Groups[group]
		if !ok || !limited {
			ctx.Next()
			return
		}
		if rules.Subject != nil {
			if wait, allowed := l.allow(ctx.Request.Context(), group, "subject", subjectOf(ctx, group), *rules.Subject); !allowed {
				reject(ctx, group, wait)
				return
			}
		}
		if rules.Total != nil {
			if wait, allowed := l.allow(ctx.Request.Context(), group, "total", "all", *rules.Total); !allowed {
				reject(ctx, group, wait)
				return
			}
		}
		count(group, "allowed")
		ctx.Next()
	}
}

// allow asks Redis; when Redis fails, a Total budget falls back to an in-process limiter at rate/instances and a
// Subject budget lets the request through (counted as error_open): fairness is lost briefly, capacity is not.
func (l *Limiter) allow(ctx context.Context, group Group, layer, subject string, limit redis_rate.Limit) (time.Duration, bool) {
	if time.Now().UnixNano() >= l.openTill.Load() {
		// Detached from the client: a caller hanging up must not open the breaker and switch the limits off.
		result, err := l.redis.Allow(context.WithoutCancel(ctx), "rl:"+string(group)+":"+layer+":"+subject, limit)
		if err == nil {
			return result.RetryAfter, result.Allowed > 0
		}
		l.openTill.Store(time.Now().Add(breakerCooldown).UnixNano())
	}
	if layer != "total" {
		count(group, "error_open")
		return 0, true
	}
	local := l.localLimiter(group, limit)
	if local.Allow() {
		count(group, "fallback_allowed")
		return 0, true
	}
	count(group, "fallback_limited")
	return time.Second, false
}

func (l *Limiter) localLimiter(group Group, limit redis_rate.Limit) *rate.Limiter {
	if existing, ok := l.local.Load(group); ok {
		return existing.(*rate.Limiter)
	}
	perSecond := float64(limit.Rate) / limit.Period.Seconds() / float64(l.cfg.Instances)
	burst := max(1, limit.Burst/l.cfg.Instances)
	created, _ := l.local.LoadOrStore(group, rate.NewLimiter(rate.Limit(perSecond), burst))
	return created.(*rate.Limiter)
}

func reject(ctx *gin.Context, group Group, wait time.Duration) {
	count(group, "limited")
	seconds := max(1, int(math.Ceil(wait.Seconds())))
	ctx.Header("Retry-After", strconv.Itoa(seconds))
	problem.Abort(ctx, http.StatusTooManyRequests, problem.CodeRateLimited, "Too many requests. Retry after the time in Retry-After.")
}
