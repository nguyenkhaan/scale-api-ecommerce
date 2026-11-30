package backend_test

import (
	"net/http"
	"testing"

	"cloudian/cloudian-scale/internal/model"
	"cloudian/cloudian-scale/internal/module/catalog"
)

// Public catalog reads carry the running flash sale price of a SKU (OpenAPI Sku.current_offer), so cards and the
// product page can show it; SKUs outside a running campaign carry none.
func TestPublicCatalogShowsOnlyRunningFlashSaleOffers(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	router := newCatalogRouter(t, database)
	client := newTestClient(router)

	running := cartSeedSKU(t, database, cartSKUOptions{Price: 100_000})
	upcoming := cartSeedSKU(t, database, cartSKUOptions{Price: 100_000})
	stopped := cartSeedSKU(t, database, cartSKUOptions{Price: 100_000})
	regular := cartSeedSKU(t, database, cartSKUOptions{Price: 100_000})
	runningItem := cartSeedSale(t, database, running, cartSaleOptions{SalePrice: 65_000, PurchaseLimit: 3})
	cartSeedSale(t, database, upcoming, cartSaleOptions{StartsInSecs: 600, EndsInSecs: 4200})
	cartSeedSale(t, database, stopped, cartSaleOptions{Status: model.FlashSaleStatusStopped})

	response := client.send(t, http.MethodGet, "/api/products?limit=100", nil)
	if response.Code != http.StatusOK {
		t.Fatalf("list products = %d; body = %s", response.Code, response.Body.String())
	}
	offers := map[string]*catalog.CurrentOfferResponse{}
	for _, product := range decodeJSON[catalog.ProductPageResponse](t, response).Items {
		for _, sku := range product.SKUs {
			offers[sku.ID] = sku.CurrentOffer
		}
	}
	offer := offers[running]
	if offer == nil || offer.FlashSaleItemID != runningItem || offer.Price != 65_000 || offer.PurchaseLimit != 3 ||
		!offer.EndsAt.After(offer.StartsAt) {
		t.Errorf("running SKU offer = %+v, want item %s at 65000 with limit 3", offer, runningItem)
	}
	for name, skuID := range map[string]string{"upcoming": upcoming, "stopped": stopped, "regular": regular} {
		if offers[skuID] != nil {
			t.Errorf("%s SKU has an offer %+v, want none", name, offers[skuID])
		}
	}

	var productID string
	database.Raw(`SELECT product_id FROM skus WHERE id = ?`, running).Scan(&productID)
	detail := client.send(t, http.MethodGet, "/api/products/"+productID, nil)
	product := decodeJSON[catalog.ProductResponse](t, detail)
	if detail.Code != http.StatusOK || len(product.SKUs) != 1 || product.SKUs[0].CurrentOffer == nil ||
		product.SKUs[0].CurrentOffer.FlashSaleItemID != runningItem {
		t.Errorf("product detail = %d %+v, want the running offer", detail.Code, product.SKUs)
	}
	var maxPerOrder int
	database.Raw(`SELECT max_quantity_per_order FROM skus WHERE id = ?`, running).Scan(&maxPerOrder)
	if len(product.SKUs) == 1 && (maxPerOrder < 1 || product.SKUs[0].MaxQuantityPerOrder != maxPerOrder) {
		t.Errorf("SKU max_quantity_per_order = %d, want the stored %d", product.SKUs[0].MaxQuantityPerOrder, maxPerOrder)
	}
}
