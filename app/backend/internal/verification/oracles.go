package verification

// usageReservationsByStatus sums one customer's reservations of a flash sale item in the given status.
// It joins through the customer's orders because usage rows are keyed by (flash_sale_item_id, user_id).
const usageReservationsByStatus = `
	FROM flash_sale_customer_usage u
	LEFT JOIN orders o ON o.user_id = u.user_id
	LEFT JOIN order_items oi ON oi.order_id = o.id AND oi.flash_sale_item_id = u.flash_sale_item_id
	LEFT JOIN inventory_reservations r ON r.order_item_id = oi.id AND r.status = `

// quotaReservationsByStatus sums the reservations of a flash sale item in the given status.
const quotaReservationsByStatus = `
	FROM flash_sale_items f
	LEFT JOIN order_items oi ON oi.flash_sale_item_id = f.id
	LEFT JOIN inventory_reservations r ON r.order_item_id = oi.id AND r.status = `

var oracles = []Oracle{
	{
		ID:   "INV-01",
		Rule: "on_hand >= 0, reserved >= 0 and reserved <= on_hand for every SKU",
		query: `SELECT sku_id::text AS offender FROM inventories
			WHERE on_hand < 0 OR reserved < 0 OR reserved > on_hand`,
	},
	{
		ID:   "INV-02",
		Rule: "inventories.reserved equals the active reservations of the SKU",
		query: `SELECT i.sku_id::text AS offender FROM inventories i
			LEFT JOIN inventory_reservations r ON r.sku_id = i.sku_id AND r.status = 'active'
			GROUP BY i.sku_id, i.reserved HAVING i.reserved <> COALESCE(SUM(r.quantity), 0)`,
	},
	{
		ID:   "INV-03",
		Rule: "a pending order holds an active reservation of the exact quantity for every line",
		query: `SELECT o.id::text AS offender FROM orders o
			JOIN order_items oi ON oi.order_id = o.id
			LEFT JOIN inventory_reservations r ON r.order_item_id = oi.id AND r.status = 'active'
			WHERE o.status = 'pending_payment'
			GROUP BY o.id
			HAVING COUNT(*) <> COUNT(r.id) OR bool_or(r.quantity <> oi.quantity OR r.sku_id <> oi.sku_id)`,
	},
	{
		// Counter deltas left by a rejected checkout are caught by the INV-02/09/10 equalities; this oracle
		// catches the other half of a partial write: an order without lines or with an unreserved line.
		ID:   "INV-04",
		Rule: "no partial order: every order has lines and every line has exactly one reservation",
		query: `SELECT o.id::text AS offender FROM orders o
			LEFT JOIN order_items oi ON oi.order_id = o.id
			LEFT JOIN inventory_reservations r ON r.order_item_id = oi.id
			GROUP BY o.id
			HAVING COUNT(oi.id) = 0 OR COUNT(r.id) <> COUNT(oi.id) OR bool_or(r.quantity <> oi.quantity)`,
	},
	{
		ID:   "INV-05",
		Rule: "one account and idempotency key create at most one order, and that order exists",
		query: `SELECT 'duplicate_order:' || COALESCE(response_body->>'id', '<no id>') AS offender FROM idempotency_records
			WHERE response_status = 201 GROUP BY response_body->>'id' HAVING COUNT(*) > 1
			UNION ALL
			SELECT 'missing_order:' || r.id::text FROM idempotency_records r
			LEFT JOIN orders o ON o.id::text = r.response_body->>'id' AND o.user_id = r.user_id
			WHERE r.response_status = 201 AND o.id IS NULL`,
	},
	{
		// The inventory_reservations_released_check constraint already enforces this shape; a reservation ended
		// twice (released and finalized, or counters moved twice) shows up in the INV-02/07/09/10/12 counters.
		ID:   "INV-06",
		Rule: "a reservation is either active without an end time or ended with one (double endings: see INV-02/07/09/10/12)",
		query: `SELECT id::text AS offender FROM inventory_reservations
			WHERE (status = 'active') <> (released_at IS NULL)`,
	},
	{
		ID:   "INV-07",
		Rule: "a confirmed order has exactly one applied verified success event and its lines were sold exactly once",
		query: `SELECT 'unpaid_confirmed:' || o.id::text AS offender FROM orders o
			LEFT JOIN payment_sessions s ON s.order_id = o.id
			LEFT JOIN payment_events e ON e.payment_session_id = s.id AND e.source_verified
				AND e.event_type = 'succeeded' AND e.result = 'applied'
			WHERE o.status = 'confirmed' GROUP BY o.id HAVING COUNT(e.id) <> 1
			UNION ALL
			SELECT 'applied_success_not_confirmed:' || o.id::text FROM orders o
			JOIN payment_sessions s ON s.order_id = o.id
			JOIN payment_events e ON e.payment_session_id = s.id AND e.event_type = 'succeeded' AND e.result = 'applied'
			WHERE o.status <> 'confirmed'
			UNION ALL
			SELECT 'quota_sold:' || f.id::text` + quotaReservationsByStatus + `'finalized'
			GROUP BY f.id, f.quota_sold HAVING f.quota_sold <> COALESCE(SUM(r.quantity), 0)
			UNION ALL
			SELECT 'usage_sold:' || u.flash_sale_item_id::text || '/' || u.user_id::text` + usageReservationsByStatus + `'finalized'
			GROUP BY u.flash_sale_item_id, u.user_id, u.sold_quantity
			HAVING u.sold_quantity <> COALESCE(SUM(r.quantity), 0)`,
	},
	{
		ID:   "INV-08",
		Rule: "failed, cancelled and expired orders hold nothing; confirmed orders only hold sold reservations",
		query: `SELECT DISTINCT o.id::text AS offender FROM orders o
			JOIN order_items oi ON oi.order_id = o.id
			JOIN inventory_reservations r ON r.order_item_id = oi.id
			WHERE (o.status <> 'pending_payment' AND r.status = 'active')
			   OR (o.status = 'confirmed' AND r.status <> 'finalized')
			   OR (o.status IN ('payment_failed', 'cancelled', 'expired') AND r.status <> 'released')`,
	},
	{
		ID:   "INV-09",
		Rule: "quota counters are non-negative, within quota_total and quota_reserved equals active reservations",
		query: `SELECT 'quota_reserved:' || f.id::text AS offender` + quotaReservationsByStatus + `'active'
			GROUP BY f.id, f.quota_reserved HAVING f.quota_reserved <> COALESCE(SUM(r.quantity), 0)
			UNION ALL
			SELECT 'quota_bounds:' || id::text FROM flash_sale_items
			WHERE quota_reserved < 0 OR quota_sold < 0 OR quota_reserved + quota_sold > quota_total`,
	},
	{
		ID:   "INV-10",
		Rule: "a customer's held + bought quantity stays within the purchase limit and matches active reservations",
		query: `SELECT 'usage_reserved:' || u.flash_sale_item_id::text || '/' || u.user_id::text AS offender` +
			usageReservationsByStatus + `'active'
			GROUP BY u.flash_sale_item_id, u.user_id, u.reserved_quantity
			HAVING u.reserved_quantity <> COALESCE(SUM(r.quantity), 0)
			UNION ALL
			SELECT 'purchase_limit:' || u.flash_sale_item_id::text || '/' || u.user_id::text
			FROM flash_sale_customer_usage u JOIN flash_sale_items f ON f.id = u.flash_sale_item_id
			WHERE u.reserved_quantity < 0 OR u.sold_quantity < 0
			   OR u.reserved_quantity + u.sold_quantity > f.purchase_limit
			UNION ALL
			SELECT DISTINCT 'usage_missing:' || oi.flash_sale_item_id::text || '/' || o.user_id::text
			FROM order_items oi JOIN orders o ON o.id = oi.order_id
			LEFT JOIN flash_sale_customer_usage u
				ON u.flash_sale_item_id = oi.flash_sale_item_id AND u.user_id = o.user_id
			WHERE oi.flash_sale_item_id IS NOT NULL AND u.user_id IS NULL`,
	},
	{
		ID:   "INV-11",
		Rule: "order total equals its line snapshots; payment session and applied events use that amount and currency",
		query: `SELECT 'order_total:' || o.id::text AS offender FROM orders o
			JOIN order_items oi ON oi.order_id = o.id
			GROUP BY o.id, o.total_amount HAVING o.total_amount <> SUM(oi.subtotal)
			UNION ALL
			SELECT 'session_amount:' || s.id::text FROM payment_sessions s JOIN orders o ON o.id = s.order_id
			WHERE s.amount <> o.total_amount OR s.currency <> o.currency
			UNION ALL
			SELECT 'applied_event_amount:' || e.id::text FROM payment_events e
			JOIN payment_sessions s ON s.id = e.payment_session_id
			WHERE e.result = 'applied' AND (e.amount <> s.amount OR e.currency <> s.currency)`,
	},
	{
		// Initial stock is itself a ledger row (reason INITIAL_STOCK), so the ledger sum covers it.
		ID:   "INV-12",
		Rule: "on_hand equals the inventory ledger sum minus the quantity of confirmed orders",
		query: `SELECT i.sku_id::text AS offender FROM inventories i
			LEFT JOIN (SELECT sku_id, SUM(delta) AS delta FROM inventory_adjustments GROUP BY sku_id) a
				ON a.sku_id = i.sku_id
			LEFT JOIN (SELECT sku_id, SUM(quantity) AS quantity FROM inventory_reservations
				WHERE status = 'finalized' GROUP BY sku_id) s ON s.sku_id = i.sku_id
			WHERE i.on_hand <> COALESCE(a.delta, 0) - COALESCE(s.quantity, 0)`,
	},
}
