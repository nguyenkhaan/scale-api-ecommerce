package notification

import (
	"errors"
	"net/http"
	"strconv"

	"cloudian/cloudian-scale/internal/httpserver/problem"
	"cloudian/cloudian-scale/internal/module/auth"
	"github.com/gin-gonic/gin"
)

type Controller struct {
	service *Service
}

func NewController(service *Service) *Controller {
	return &Controller{service: service}
}

func (controller *Controller) List(context *gin.Context) {
	identity, ok := auth.CurrentIdentity(context)
	if !ok {
		problem.Abort(context, http.StatusUnauthorized, problem.CodeUnauthenticated, "A valid session is required.")
		return
	}
	query := ListQuery{Cursor: context.Query("cursor"), Limit: DefaultPageLimit}
	if rawLimit := context.Query("limit"); rawLimit != "" {
		limit, err := strconv.Atoi(rawLimit)
		if err != nil {
			problem.AbortValidation(context, []problem.Violation{{Field: "limit", Reason: "must be an integer between 1 and 100"}})
			return
		}
		query.Limit = limit
	}
	if len(query.Cursor) > 500 {
		problem.AbortValidation(context, []problem.Violation{{Field: "cursor", Reason: "is invalid for this query"}})
		return
	}
	page, err := controller.service.List(context.Request.Context(), identity.UserID, query)
	switch {
	case errors.Is(err, ErrInvalidLimit):
		problem.AbortValidation(context, []problem.Violation{{Field: "limit", Reason: "must be an integer between 1 and 100"}})
	case errors.Is(err, ErrInvalidCursor):
		problem.AbortValidation(context, []problem.Violation{{Field: "cursor", Reason: "is invalid for this query"}})
	case err != nil:
		problem.AbortInternal(context, err)
	default:
		context.JSON(http.StatusOK, page)
	}
}

func (controller *Controller) MarkRead(context *gin.Context) {
	identity, ok := auth.CurrentIdentity(context)
	if !ok {
		problem.Abort(context, http.StatusUnauthorized, problem.CodeUnauthenticated, "A valid session is required.")
		return
	}
	if err := controller.service.MarkRead(context.Request.Context(), identity.UserID, context.Param("notificationId")); err != nil {
		if errors.Is(err, ErrNotFound) {
			problem.Abort(context, http.StatusNotFound, problem.CodeResourceNotFound, "Notification not found.")
		} else {
			problem.AbortInternal(context, err)
		}
		return
	}
	context.Status(http.StatusNoContent)
}
