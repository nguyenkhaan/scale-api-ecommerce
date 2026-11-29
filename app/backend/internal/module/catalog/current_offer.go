package catalog

import (
	"fmt"
	"time"

	"gorm.io/gorm"
)

// CurrentOfferResponse is the flash sale price a SKU has right now. It is display-only: the preview and
// checkout re-quote price, quota and purchase limit under lock.
type CurrentOfferResponse struct {
	FlashSaleItemID string    `json:"flash_sale_item_id"`
	Price           int64     `json:"price"`
	StartsAt        time.Time `json:"starts_at"`
	EndsAt          time.Time `json:"ends_at"`
	PurchaseLimit   int       `json:"purchase_limit"`
}

type currentOfferRow struct {
	SKUID string `gorm:"column:sku_id"`
	CurrentOfferResponse
}

// attachCurrentOffers sets current_offer on every SKU that sits in a running campaign, with one query for the
// whole page. "Running" is the flash sale module's "active": scheduled and inside its window by database time,
// where the overlap rule guarantees at most one such campaign per SKU.
func attachCurrentOffers(db *gorm.DB, products []ProductResponse) error {
	var skuIDs []string
	for _, product := range products {
		for _, sku := range product.SKUs {
			skuIDs = append(skuIDs, sku.ID)
		}
	}
	if len(skuIDs) == 0 {
		return nil
	}
	var rows []currentOfferRow
	if err := db.Raw(`
		SELECT i.sku_id, i.id AS flash_sale_item_id, i.sale_price AS price, c.starts_at, c.ends_at, i.purchase_limit
		FROM flash_sale_items i
		JOIN flash_sale_campaigns c ON c.id = i.campaign_id
		WHERE i.sku_id IN ? AND c.status = 'scheduled' AND c.starts_at <= now() AND c.ends_at > now()`,
		skuIDs,
	).Scan(&rows).Error; err != nil {
		return fmt.Errorf("load current flash sale offers: %w", err)
	}
	offers := make(map[string]*CurrentOfferResponse, len(rows))
	for i := range rows {
		offers[rows[i].SKUID] = &rows[i].CurrentOfferResponse
	}
	for p := range products {
		for s := range products[p].SKUs {
			products[p].SKUs[s].CurrentOffer = offers[products[p].SKUs[s].ID]
		}
	}
	return nil
}
