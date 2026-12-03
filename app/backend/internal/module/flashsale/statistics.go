package flashsale

import (
	"net/http"
	"uuid"

	"cloudian/cloudian-scale/internal/httpserver/problem"
	"github.com/gin-gonic/gin"
)

func (c *Controller) Statistics(ctx *gin.Context) {
	id, err := uuid.Parse(ctx.Param("flashSaleId"))
	if err != nil {
		problem.AbortValidation(ctx, []problem.Violation{{Field: "flashSaleId", Reason: "must be a valid UUID"}})
		return
	}
	var result struct {
		CampaignID string `json:"campaign_id"`
		Reserved   int64  `json:"reserved"`
		Sold       int64  `json:"sold"`
		Rejected   int64  `json:"rejected_checkouts"`
	}
	query := c.service.database.WithContext(ctx.Request.Context()).Raw(`SELECT c.id AS campaign_id, COALESCE((SELECT SUM(i.quota_reserved) FROM flash_sale_items i WHERE i.campaign_id=c.id),0) AS reserved, COALESCE((SELECT SUM(i.quota_sold) FROM flash_sale_items i WHERE i.campaign_id=c.id),0) AS sold, (SELECT COUNT(*) FROM sale_checkout_rejections r WHERE r.campaign_id=c.id) AS rejected FROM flash_sale_campaigns c WHERE c.id=?`, id.String()).Scan(&result)
	if query.Error != nil {
		problem.AbortInternal(ctx, query.Error)
		return
	}
	if query.RowsAffected == 0 {
		problem.Abort(ctx, http.StatusNotFound, problem.CodeNotFound, "Flash sale not found.")
		return
	}
	ctx.JSON(http.StatusOK, result)
}
