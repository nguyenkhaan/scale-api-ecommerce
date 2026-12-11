package main

import (
	"cloudian/cloudian-scale/internal/config"
	"cloudian/cloudian-scale/internal/database"
	"cloudian/cloudian-scale/internal/metrics"
	"cloudian/cloudian-scale/internal/notification"
	"context"
	"log"
	"log/slog"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/prometheus/client_golang/prometheus"
)

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	applicationConfig, err := config.Load()
	if err != nil {
		return err
	}
	rabbitMQURL, err := config.LoadRabbitMQURL()
	if err != nil {
		return err
	}
	startup, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	postgres, err := database.Open(startup, applicationConfig.DatabaseUrl)
	if err != nil {
		return err
	}
	defer postgres.Close()
	worker, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	if strings.TrimSpace(os.Getenv("OUTBOX_PUBLISHER_METRICS_ADDR")) != "" {
		if err := prometheus.Register(notification.NewOutboxBacklogCollector(postgres.ORM())); err != nil {
			return err
		}
	}
	metricsAddr, err := metrics.Start(worker, os.Getenv("OUTBOX_PUBLISHER_METRICS_ADDR"), postgres.SQL())
	if err != nil {
		return err
	}
	slog.Info("outbox-publisher started", "metrics_addr", metricsAddr)
	return notification.RunOutboxPublisher(worker, postgres.ORM(), rabbitMQURL)
}
