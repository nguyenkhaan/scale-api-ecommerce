package config

import (
	"errors"
	"fmt"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	DatabaseUrl string
	Port        string
	Env         string
	// MetricsAddr is the internal listener for the API's /metrics (METRICS_ADDR); empty disables it.
	MetricsAddr string
}

func loadDotEnv() error {
	err := godotenv.Load()
	if err == nil || errors.Is(err, os.ErrNotExist) {
		return nil
	}
	return fmt.Errorf("load .env: %w", err)
}

// IsLocalEnvironment reports whether the API runs on plain-HTTP developer or test machines.
func IsLocalEnvironment(environment string) bool {
	switch strings.ToLower(strings.TrimSpace(environment)) {
	case "dev", "development", "test":
		return true
	}
	return false
}

func Load() (Config, error) {
	if err := loadDotEnv(); err != nil {
		return Config{}, err
	}
	env := strings.TrimSpace(os.Getenv("ENV"))
	databaseUrl := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if strings.EqualFold(env, "test") {
		databaseUrl = strings.TrimSpace(os.Getenv("TEST_DATABASE_URL"))
		if databaseUrl == "" {
			return Config{}, errors.New("TEST_DATABASE_URL is required when ENV=test")
		}
	}
	if databaseUrl == "" {
		return Config{}, errors.New("DATABASE_URL is required")
	}
	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "4000"
	}
	return Config{
		DatabaseUrl: databaseUrl,
		Port:        port,
		Env:         env,
		MetricsAddr: strings.TrimSpace(os.Getenv("METRICS_ADDR")),
	}, nil
}

func LoadRabbitMQURL() (string, error) {
	if err := loadDotEnv(); err != nil {
		return "", err
	}
	url := strings.TrimSpace(os.Getenv("RABBITMQ_URL"))
	if url == "" {
		return "", errors.New("RABBITMQ_URL is required for notification workers")
	}
	return url, nil
}
