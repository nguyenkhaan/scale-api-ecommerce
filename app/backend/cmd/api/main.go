package main

import (
	"cloudian/cloudian-scale/internal/config"
	"cloudian/cloudian-scale/internal/database"
	"cloudian/cloudian-scale/internal/httpserver"
	"cloudian/cloudian-scale/internal/metrics"
	"cloudian/cloudian-scale/internal/module/auth"
	"cloudian/cloudian-scale/internal/module/cart"
	"cloudian/cloudian-scale/internal/module/catalog"
	"cloudian/cloudian-scale/internal/module/flashsale"
	"cloudian/cloudian-scale/internal/module/inventory"
	"cloudian/cloudian-scale/internal/module/media"
	notificationmodule "cloudian/cloudian-scale/internal/module/notification"
	"cloudian/cloudian-scale/internal/module/order"
	"cloudian/cloudian-scale/internal/module/payment"
	"context"
	"fmt"
	"log"
	"net"
	"os/signal"
	"syscall"
	"time"

	"gorm.io/gorm"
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
	startupContext, cancel := context.WithTimeout(
		context.Background(), 15*time.Second,
	)
	defer cancel()
	postgresDatabase, err := database.Open(startupContext, applicationConfig.DatabaseUrl)
	if err != nil {
		return err
	}
	defer postgresDatabase.Close()
	if err := postgresDatabase.CheckSchema(startupContext); err != nil {
		return fmt.Errorf("startup schema check: %w", err)
	}
	appCtx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	metricsAddr, err := metrics.Start(appCtx, applicationConfig.MetricsAddr, postgresDatabase.SQL())
	if err != nil {
		return err
	}
	if metricsAddr != "" {
		log.Printf("metrics listening on %s/metrics", metricsAddr)
	}
	//Khoi tao service moi o day, sau do tien hanh truyen vao ben trong depedency
	authService, err := auth.NewService(postgresDatabase.ORM(), auth.DefaultPasswordCost)
	if err != nil {
		return err
	}
	catalogService, err := catalog.NewService(postgresDatabase.ORM())
	if err != nil {
		return err
	}
	inventoryService, err := inventory.NewService(postgresDatabase.ORM())
	if err != nil {
		return err
	}
	flashSaleService, err := flashsale.NewService(postgresDatabase.ORM())
	if err != nil {
		return err
	}
	cartService, err := cart.NewService(postgresDatabase.ORM())
	if err != nil {
		return err
	}
	orderQueries, err := order.NewOrderQueries(postgresDatabase.ORM())
	if err != nil {
		return err
	}
	checkoutService, err := order.NewCheckoutService(postgresDatabase.ORM(), order.NewCheckoutCounters())
	if err != nil {
		return err
	}
	notificationService, err := notificationmodule.NewService(postgresDatabase.ORM())
	if err != nil {
		return err
	}
	paymentService, err := newPaymentService(postgresDatabase.ORM())
	if err != nil {
		return err
	}
	catalogCache, rateLimiter, redisCloser, err := newScaling(postgresDatabase.ORM())
	if err != nil {
		return err
	}
	if redisCloser != nil {
		defer func() {
			if closeErr := redisCloser.Close(); closeErr != nil {
				log.Printf("close redis client: %v", closeErr)
			}
		}()
	}
	mediaCfg := media.LoadS3ConfigFromEnv()
	mediaStore := media.NewS3Store(mediaCfg)
	//Khoi tao dependencies
	router := httpserver.NewRouter(httpserver.Dependencies{
		Database:            postgresDatabase,
		AuthService:         authService,
		CatalogService:      catalogService,
		InventoryService:    inventoryService,
		FlashSaleService:    flashSaleService,
		CartService:         cartService,
		OrderQueries:        orderQueries,
		CheckoutService:     checkoutService,
		PaymentService:      paymentService,
		NotificationService: notificationService,
		MediaStore:          mediaStore,
		MediaPublicBaseURL:  mediaCfg.PublicBaseURL,
		SecureCookies:       !config.IsLocalEnvironment(applicationConfig.Env),
		RateLimiter:         rateLimiter,
		CatalogCache:        catalogCache,
		TrustedProxies:      applicationConfig.TrustedProxies,
	})
	// Thuc hien dang ky api docs.
	if applicationConfig.Env == "dev" || applicationConfig.Env == "development" {
		httpserver.RegisterOpenAPIDocs(router, "../../docs/technical/api/openapi.yaml")
	}
	listener, err := net.Listen("tcp", fmt.Sprintf(":%v", applicationConfig.Port))
	if err != nil {
		return fmt.Errorf("listen on :%v: %w", applicationConfig.Port, err)
	}
	log.Printf("api listening on %s", listener.Addr().String())
	return serveHTTP(appCtx, listener, router, loadShutdownTimeout())
}

// newPaymentService wires the simulator to deliver over HTTP to the real callback endpoint, so signature
// verification and event persistence are exercised exactly as an external gateway would.
func newPaymentService(orm *gorm.DB) (*payment.Service, error) {
	paymentConfig, err := payment.LoadConfig()
	if err != nil {
		return nil, err
	}
	var sender payment.Sender
	if paymentConfig.SimulatorEnabled {
		sender = payment.NewHTTPSender(paymentConfig.CallbackURL, nil)
	}
	return payment.NewService(orm, paymentConfig, sender)
}
