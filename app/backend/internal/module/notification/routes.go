package notification

import "github.com/gin-gonic/gin"

func RegisterRoutes(api *gin.RouterGroup, controller *Controller, requireSession gin.HandlerFunc) {
	notifications := api.Group("/notifications", requireSession)
	notifications.GET("", controller.List)
	notifications.POST("/:notificationId/read", controller.MarkRead)
}
