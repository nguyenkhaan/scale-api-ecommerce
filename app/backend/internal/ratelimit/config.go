package ratelimit

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/go-redis/redis_rate/v10"
)

// Rules are the two optional layers of one route group: Subject is per caller (session, or IP when anonymous) for
// fairness; Total is the group's budget across every API instance, the early rejection that protects capacity.
type Rules struct {
	Subject *redis_rate.Limit
	Total   *redis_rate.Limit
}

type Config struct {
	Enabled bool
	// Instances divides a Total budget when Redis is down and each instance falls back to counting alone, so the
	// overall limit does not multiply with the number of replicas (PERF-06).
	Instances int
	Groups    map[Group]Rules
}

// defaults apply when RATE_LIMIT_ENABLED=true and the group's variables are unset; each is overridable, e.g.
// RATE_LIMIT_CHECKOUT_SUBJECT=30/m or RATE_LIMIT_CHECKOUT_TOTAL=200/s:400 (rate/period[:burst]), "off" disables.
var defaults = map[Group]struct{ subject, total string }{
	GroupAuth:     {subject: "20/m"},
	GroupCheckout: {subject: "30/m"},
	GroupCart:     {subject: "120/m"},
	GroupCatalog:  {subject: "600/m"},
	GroupPayment:  {total: "100/s"},
}

func LoadConfig() (Config, error) {
	cfg := Config{Instances: 1, Groups: map[Group]Rules{}}
	enabled, err := strconv.ParseBool(envOr("RATE_LIMIT_ENABLED", "false"))
	if err != nil {
		return cfg, fmt.Errorf("RATE_LIMIT_ENABLED: %w", err)
	}
	cfg.Enabled = enabled
	if raw := strings.TrimSpace(os.Getenv("API_INSTANCES")); raw != "" {
		if cfg.Instances, err = strconv.Atoi(raw); err != nil || cfg.Instances < 1 || cfg.Instances > 64 {
			return cfg, fmt.Errorf("API_INSTANCES=%q: want 1 to 64", raw)
		}
	}
	for group, fallback := range defaults {
		prefix := "RATE_LIMIT_" + strings.ToUpper(string(group))
		subject, err := parseLimit(prefix+"_SUBJECT", envOr(prefix+"_SUBJECT", fallback.subject))
		if err != nil {
			return cfg, err
		}
		total, err := parseLimit(prefix+"_TOTAL", envOr(prefix+"_TOTAL", fallback.total))
		if err != nil {
			return cfg, err
		}
		if subject != nil || total != nil {
			cfg.Groups[group] = Rules{Subject: subject, Total: total}
		}
	}
	return cfg, nil
}

// parseLimit reads "rate/period[:burst]" with period s or m; empty or "off" means no limit for that layer.
func parseLimit(name, raw string) (*redis_rate.Limit, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" || strings.EqualFold(raw, "off") {
		return nil, nil
	}
	spec, burstText, hasBurst := strings.Cut(raw, ":")
	rateText, periodText, ok := strings.Cut(spec, "/")
	rate, err := strconv.Atoi(rateText)
	periods := map[string]time.Duration{"s": time.Second, "m": time.Minute}
	period, known := periods[periodText]
	if !ok || err != nil || rate < 1 || !known {
		return nil, fmt.Errorf("%s=%q: want rate/period[:burst] with period s or m, e.g. 30/m", name, raw)
	}
	limit := redis_rate.Limit{Rate: rate, Burst: rate, Period: period}
	if hasBurst {
		if limit.Burst, err = strconv.Atoi(burstText); err != nil || limit.Burst < 1 {
			return nil, fmt.Errorf("%s=%q: burst must be a positive integer", name, raw)
		}
	}
	return &limit, nil
}

func envOr(name, fallback string) string {
	if value, set := os.LookupEnv(name); set && strings.TrimSpace(value) != "" {
		return value
	}
	return fallback
}
