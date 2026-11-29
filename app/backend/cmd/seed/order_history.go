package main

import (
	"fmt"

	"gorm.io/gorm"
)

// The seed refreshes fixture counters, but holds and sales only ever come from orders. These subqueries keep
// sold counters equal to the confirmed history (INV-07) when a reseed runs after orders were paid.
const (
	confirmedItemQuantity = `(SELECT COALESCE(SUM(r.quantity), 0) FROM order_items oi
		JOIN inventory_reservations r ON r.order_item_id = oi.id
		WHERE oi.flash_sale_item_id = EXCLUDED.id AND r.status = 'finalized')`
	confirmedUsageQuantity = `(SELECT COALESCE(SUM(r.quantity), 0) FROM orders o
		JOIN order_items oi ON oi.order_id = o.id
		JOIN inventory_reservations r ON r.order_item_id = oi.id
		WHERE o.user_id = EXCLUDED.user_id AND oi.flash_sale_item_id = EXCLUDED.flash_sale_item_id
			AND r.status = 'finalized')`
)

// refuseHeldFixtureStock stops a reseed while pending orders hold fixture stock. Overwriting a live hold with
// the fixture's counters would break INV-02/09/10 and drive the counters negative once those orders end.
// Checkout locks inventory rows before reserving, so locking them first makes this check atomic.
func refuseHeldFixtureStock(transaction *gorm.DB, data fixture) error {
	skuIDs := make([]string, 0, len(data.Inventories))
	for _, inventory := range data.Inventories {
		skuIDs = append(skuIDs, inventory.SKUID)
	}
	if err := transaction.Exec(
		`SELECT sku_id FROM inventories WHERE sku_id IN ? ORDER BY sku_id FOR UPDATE`, skuIDs,
	).Error; err != nil {
		return fmt.Errorf("lock fixture inventories: %w", err)
	}
	var holding int64
	if err := transaction.Raw(
		`SELECT count(DISTINCT oi.order_id) FROM inventory_reservations r
		 JOIN order_items oi ON oi.id = r.order_item_id
		 WHERE r.status = 'active' AND r.sku_id IN ?`, skuIDs,
	).Scan(&holding).Error; err != nil {
		return fmt.Errorf("count orders holding fixture stock: %w", err)
	}
	if holding > 0 {
		return fmt.Errorf("%d pending order(s) still hold fixture stock; cancel them or let the expiry worker "+
			"end them, then seed again", holding)
	}
	return nil
}
