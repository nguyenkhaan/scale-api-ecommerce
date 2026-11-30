package backend_test

import (
	"encoding/json"
	"testing"
)

// Cart lines carry display context (image, variant, regular price, sale name, end and limit) so the cart screen
// can show them without extra requests; prices stay reference-only until preview.
func TestCartLinesCarryDisplayContext(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	router := cartNewRouter(t, database)
	customer := cartNewCustomer(t, router, database, "cart-display")
	saleSKU := cartSeedSKU(t, database, cartSKUOptions{Price: 199_000})
	regularSKU := cartSeedSKU(t, database, cartSKUOptions{Price: 250_000})
	cartExec(t, database, `UPDATE skus SET attributes = '{"màu": "Đen", "kích cỡ": "M"}' WHERE id = ?`, saleSKU)
	cartExec(t, database, `UPDATE products SET image_url = '/img/products/tshirt-black.svg'
		WHERE id = (SELECT product_id FROM skus WHERE id = ?)`, saleSKU)
	saleItem := cartSeedSale(t, database, saleSKU, cartSaleOptions{SalePrice: 129_000, PurchaseLimit: 2})
	cartPut(t, customer.testClient, saleSKU, map[string]any{"quantity": 1, "price_source": "flash_sale", "flash_sale_item_id": saleItem})
	cartAdd(t, customer.testClient, regularSKU, 1)

	view := cartGet(t, customer.testClient)
	sale := cartFindItem(t, view, saleSKU)
	var attributes map[string]string
	if err := json.Unmarshal(sale.SKUAttributes, &attributes); err != nil || attributes["màu"] != "Đen" {
		t.Errorf("sku_attributes = %s (%v), want the SKU's attributes", sale.SKUAttributes, err)
	}
	if sale.ImageURL == nil || *sale.ImageURL != "/img/products/tshirt-black.svg" || sale.ProductID == "" ||
		sale.RegularPrice != 199_000 || sale.ReferenceUnitPrice != 129_000 {
		t.Errorf("sale line = %+v, want image, product, regular 199000 and reference 129000", sale)
	}
	if sale.CampaignName == nil || sale.SaleEndsAt == nil || sale.PurchaseLimit == nil || *sale.PurchaseLimit != 2 {
		t.Errorf("sale context = %v %v %v, want campaign name, end and limit 2", sale.CampaignName, sale.SaleEndsAt, sale.PurchaseLimit)
	}
	regular := cartFindItem(t, view, regularSKU)
	if regular.CampaignName != nil || regular.SaleEndsAt != nil || regular.PurchaseLimit != nil || regular.RegularPrice != 250_000 {
		t.Errorf("regular line = %+v, want no sale context and regular price 250000", regular)
	}
}
