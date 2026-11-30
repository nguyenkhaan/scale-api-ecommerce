package backend_test

import (
	"context"
	"fmt"
	"sync/atomic"
	"testing"

	"cloudian/cloudian-scale/internal/verification"
	"gorm.io/gorm"
)

var lifecycleSeedCounter atomic.Int64

// lifecycleLine is one order line of a seeded pending order. FlashSaleItemID empty means regular price.
type lifecycleLine struct {
	SKUID           string
	Quantity        int
	UnitPrice       int64
	FlashSaleItemID string
	CartItemID      string
	CartItemVersion int64
}

func lifecycleSeedUser(t *testing.T, database *gorm.DB, email string) string {
	t.Helper()
	var userID string
	if err := database.Raw(
		`INSERT INTO users (id, email, email_normalized, password_hash) VALUES (gen_random_uuid(), ?, lower(?), 'x')
		 RETURNING id`, email, email,
	).Scan(&userID).Error; err != nil {
		t.Fatalf("seed user: %v", err)
	}
	return userID
}

// lifecycleSeedPendingOrder commits exactly what a successful checkout leaves behind: the order, item
// snapshots, one active reservation per line and the matching increments of inventories.reserved,
// flash_sale_items.quota_reserved and flash_sale_customer_usage.reserved_quantity.
// expiresInSecs may be negative to create an order that is already past its deadline.
func lifecycleSeedPendingOrder(t *testing.T, database *gorm.DB, userID string, expiresInSecs float64, lines ...lifecycleLine) string {
	t.Helper()
	var total int64
	for _, line := range lines {
		total += int64(line.Quantity) * line.UnitPrice
	}
	var orderID string
	err := database.Transaction(func(tx *gorm.DB) error {
		if err := tx.Raw(
			`INSERT INTO orders (user_id, order_number, total_amount, recipient_name, recipient_phone, recipient_address,
				created_at, expires_at)
			 VALUES (?, ?, ?, 'Lan', '0901234567', '1 Vo Van Ngan',
				now() + (? - 300) * interval '1 second', now() + ? * interval '1 second')
			 RETURNING id`,
			userID, fmt.Sprintf("LC-%06d", lifecycleSeedCounter.Add(1)), total, expiresInSecs, expiresInSecs,
		).Scan(&orderID).Error; err != nil {
			return fmt.Errorf("insert order: %w", err)
		}
		for _, line := range lines {
			priceSource, flashItem := "regular", any(nil)
			if line.FlashSaleItemID != "" {
				priceSource, flashItem = "flash_sale", line.FlashSaleItemID
			}
			cartItem, cartVersion := any(nil), any(nil)
			if line.CartItemID != "" {
				cartItem, cartVersion = line.CartItemID, line.CartItemVersion
			}
			var itemID string
			if err := tx.Raw(
				`INSERT INTO order_items (order_id, sku_id, sku_code, product_name, quantity, unit_price, subtotal,
					price_source, flash_sale_item_id, cart_item_id, cart_item_version)
				 SELECT ?, s.id, s.code, p.name, ?, ?, ?, ?, ?, ?, ? FROM skus s JOIN products p ON p.id = s.product_id
				 WHERE s.id = ? RETURNING id`,
				orderID, line.Quantity, line.UnitPrice, int64(line.Quantity)*line.UnitPrice,
				priceSource, flashItem, cartItem, cartVersion, line.SKUID,
			).Scan(&itemID).Error; err != nil {
				return fmt.Errorf("insert order item: %w", err)
			}
			statements := []struct {
				sql  string
				args []any
			}{
				{`INSERT INTO inventory_reservations (order_item_id, sku_id, quantity) VALUES (?, ?, ?)`,
					[]any{itemID, line.SKUID, line.Quantity}},
				{`UPDATE inventories SET reserved = reserved + ? WHERE sku_id = ?`, []any{line.Quantity, line.SKUID}},
			}
			if line.FlashSaleItemID != "" {
				statements = append(statements,
					struct {
						sql  string
						args []any
					}{`UPDATE flash_sale_items SET quota_reserved = quota_reserved + ? WHERE id = ?`,
						[]any{line.Quantity, line.FlashSaleItemID}},
					struct {
						sql  string
						args []any
					}{`INSERT INTO flash_sale_customer_usage (flash_sale_item_id, user_id, reserved_quantity) VALUES (?, ?, ?)
						ON CONFLICT (flash_sale_item_id, user_id)
						DO UPDATE SET reserved_quantity = flash_sale_customer_usage.reserved_quantity + EXCLUDED.reserved_quantity`,
						[]any{line.FlashSaleItemID, userID, line.Quantity}},
				)
			}
			for _, statement := range statements {
				if err := tx.Exec(statement.sql, statement.args...).Error; err != nil {
					return fmt.Errorf("seed reservation effects: %w", err)
				}
			}
		}
		return nil
	})
	if err != nil {
		t.Fatalf("seed pending order: %v", err)
	}
	return orderID
}

// lifecycleRequireInvariants runs the shared INV oracles that SQL-seeded fixtures can satisfy. INV-12 is left
// out because cartSeedSKU writes stock without its ledger row; invariant_oracle_test.go proves INV-12.
func lifecycleRequireInvariants(t *testing.T, database *gorm.DB) {
	t.Helper()
	var ids []string
	for _, oracle := range verification.Oracles() {
		if oracle.ID != "INV-12" {
			ids = append(ids, oracle.ID)
		}
	}
	requireInvariants(t, database, ids...)
}

// lifecycleMarkPaid records the payment session and applied success event a real confirmation leaves behind,
// for tests that confirm through order.Finish directly. It does nothing unless the order is confirmed, so it
// can follow a race whose winner is unknown.
func lifecycleMarkPaid(t *testing.T, database *gorm.DB, orderID string) {
	t.Helper()
	statements := []string{
		`INSERT INTO payment_sessions (order_id, status, amount, simulator_reference)
		 SELECT id, 'succeeded', total_amount, 'SIM-TEST-' || id FROM orders WHERE id = ? AND status = 'confirmed'`,
		`INSERT INTO payment_events (event_id, payment_session_id, event_type, amount, currency, payload_hash,
			source_verified, result)
		 SELECT gen_random_uuid(), s.id, 'succeeded', s.amount, s.currency, sha256(s.id::text::bytea), true, 'applied'
		 FROM payment_sessions s WHERE s.order_id = ?`,
	}
	for _, statement := range statements {
		if err := database.Exec(statement, orderID).Error; err != nil {
			t.Fatalf("record payment of confirmed order: %v", err)
		}
	}
}

// requireInvariants fails the test for every violated oracle among ids (all oracles when ids is empty).
func requireInvariants(t *testing.T, database *gorm.DB, ids ...string) {
	t.Helper()
	violations, err := verification.Check(context.Background(), database, ids...)
	if err != nil {
		t.Fatalf("run invariant oracles: %v", err)
	}
	for _, violation := range violations {
		t.Errorf("%s (%s) violated by %v", violation.ID, violation.Rule, violation.Offenders)
	}
}

type lifecycleCounters struct {
	OnHand, Reserved, QuotaReserved, QuotaSold, UsageReserved, UsageSold int64
}

// lifecycleReadCounters reads the stock, quota and usage counters touched by one flash sale line.
func lifecycleReadCounters(t *testing.T, database *gorm.DB, skuID, flashSaleItemID, userID string) lifecycleCounters {
	t.Helper()
	var counters lifecycleCounters
	if err := database.Raw(
		`SELECT i.on_hand, i.reserved,
			COALESCE(f.quota_reserved, 0) AS quota_reserved, COALESCE(f.quota_sold, 0) AS quota_sold,
			COALESCE(u.reserved_quantity, 0) AS usage_reserved, COALESCE(u.sold_quantity, 0) AS usage_sold
		 FROM inventories i
		 LEFT JOIN flash_sale_items f ON f.id = ?
		 LEFT JOIN flash_sale_customer_usage u ON u.flash_sale_item_id = f.id AND u.user_id = ?
		 WHERE i.sku_id = ?`, nilIfEmpty(flashSaleItemID), userID, skuID,
	).Scan(&counters).Error; err != nil {
		t.Fatalf("read counters: %v", err)
	}
	return counters
}

func nilIfEmpty(value string) any {
	if value == "" {
		return nil
	}
	return value
}
