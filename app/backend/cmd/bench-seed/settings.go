package main

import (
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
)

// settings sizes the bench data set; every value comes from BENCH_* so a published run can state it.
type settings struct {
	Users          int
	Products       int
	SkusPerProduct int
	OnHand         int64
	SaleSkus       int
	SaleQuota      int
	SaleMinutes    int
	Password       string
}

func loadSettings() (settings, error) {
	s := settings{Password: os.Getenv("BENCH_PASSWORD")}
	if len(s.Password) < 8 {
		return s, errors.New("BENCH_PASSWORD must be at least 8 characters")
	}
	fields := []struct {
		name     string
		target   *int
		fallback int
		max      int
	}{
		{"BENCH_USERS", &s.Users, 1000, 100_000},
		{"BENCH_PRODUCTS", &s.Products, 100, 10_000},
		{"BENCH_SKUS_PER_PRODUCT", &s.SkusPerProduct, 2, 26},
		{"BENCH_SALE_SKUS", &s.SaleSkus, 5, 100},
		{"BENCH_SALE_QUOTA", &s.SaleQuota, 50, 1_000_000},
		{"BENCH_SALE_MINUTES", &s.SaleMinutes, 240, 10_080},
	}
	for _, field := range fields {
		value, err := envInt(field.name, field.fallback, field.max)
		if err != nil {
			return s, err
		}
		*field.target = value
	}
	onHand, err := envInt("BENCH_ON_HAND", 1_000_000, 1_000_000_000)
	if err != nil {
		return s, err
	}
	s.OnHand = int64(onHand)
	return s, nil
}

func envInt(name string, fallback, max int) (int, error) {
	raw := strings.TrimSpace(os.Getenv(name))
	if raw == "" {
		return fallback, nil
	}
	value, err := strconv.Atoi(raw)
	if err != nil || value < 1 || value > max {
		return 0, fmt.Errorf("%s=%q: want an integer from 1 to %d", name, raw, max)
	}
	return value, nil
}
