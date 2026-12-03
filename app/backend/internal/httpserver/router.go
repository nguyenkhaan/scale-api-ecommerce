package httpserver

import (
	"cloudian/cloudian-scale/internal/httpserver/middleware"
	"cloudian/cloudian-scale/internal/model"
	"cloudian/cloudian-scale/internal/module/auth"
	"cloudian/cloudian-scale/internal/module/cart"
	"cloudian/cloudian-scale/internal/module/catalog"
	"cloudian/cloudian-scale/internal/module/flashsale"
	"cloudian/cloudian-scale/internal/module/health"
	"cloudian/cloudian-scale/internal/module/inventory"
	notificationmodule "cloudian/cloudian-scale/internal/module/notification"
	"cloudian/cloudian-scale/internal/module/order"
	"cloudian/cloudian-scale/internal/module/payment"

	"github.com/gin-gonic/gin"
)

type Dependencies struct {
	Database            health.DatabasePinger
	AuthService         *auth.Service
	InventoryService    *inventory.Service
	CatalogService      *catalog.Service
	FlashSaleService    *flashsale.Service
	CartService         *cart.Service
	OrderQueries        *order.OrderQueries
	CheckoutService     *order.CheckoutService
	PaymentService      *payment.Service
	NotificationService *notificationmodule.Service
	SecureCookies       bool
}

func NewRouter(dependencies Dependencies) *gin.Engine {
	//Khai bao middleware function d su dung
	requireSession := middleware.RequireSession(dependencies.AuthService)
	requireAdmin := middleware.RequireRole(model.RoleAdmin)
	corsMiddleware := middleware.CORSMiddleware()
	//Bat dau khai bao router
	router := gin.New()
	router.Use(
		middleware.MetricsMiddleware(),
		corsMiddleware,
		middleware.RequestIDMiddleware(),
		gin.LoggerWithFormatter(middleware.RequestLogFormatter),
		gin.Recovery(),
	)
	api := router.Group("/api")
	health.RegisterRoutes(api, dependencies.Database)
	auth.RegisterRoutes(
		api,
		auth.NewController(dependencies.AuthService, dependencies.SecureCookies),
		middleware.RequireSession(dependencies.AuthService),
	)
	catalogController := catalog.NewController(dependencies.CatalogService)
	catalog.RegisterRoutes(api, catalogController)
	catalog.RegisterAdminRoutes(api, catalogController, requireSession, requireAdmin)
	catalog.RegisterCategoryAdminRoutes(api, dependencies.CatalogService, requireSession, requireAdmin)
	catalog.RegisterStoreRoutes(api, dependencies.CatalogService, requireSession, requireAdmin)
	inventory.RegisterRoutes(
		api,
		inventory.NewController(dependencies.InventoryService),
		requireSession,
		requireAdmin,
	)
	if dependencies.FlashSaleService != nil {
		flashSaleController := flashsale.NewController(dependencies.FlashSaleService)
		flashsale.RegisterRoutes(api, flashSaleController, requireSession, requireAdmin)
	}
	if dependencies.CartService != nil {
		cartController := cart.NewController(dependencies.CartService)
		cart.RegisterRoutes(api, cartController, requireSession)
	}
	if dependencies.OrderQueries != nil {
		order.RegisterOrderRoutes(api, order.NewOrdersController(dependencies.OrderQueries), requireSession)
		order.RegisterAdminOrderRoutes(api, dependencies.OrderQueries, requireSession, requireAdmin)
	}
	if dependencies.CheckoutService != nil {
		order.RegisterCheckoutRoutes(api, order.NewCheckoutController(dependencies.CheckoutService), requireSession)
	}
	if dependencies.PaymentService != nil {
		payment.RegisterRoutes(api, payment.NewController(dependencies.PaymentService), requireSession, requireAdmin)
	}
	if dependencies.NotificationService != nil {
		notificationmodule.RegisterRoutes(api, notificationmodule.NewController(dependencies.NotificationService), requireSession)
	}
	//Thuc hien RegisterRoute o day
	return router
}
