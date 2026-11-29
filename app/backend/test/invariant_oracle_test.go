package backend_test

import (
	"context"
	"net/http"
	"slices"
	"testing"

	"cloudian/cloudian-scale/internal/module/order"
	"cloudian/cloudian-scale/internal/verification"
	"gorm.io/gorm"
	"uuid"
)

// invariantRecordInitialStock writes the initial_stock ledger row the catalog service writes for real SKUs, so
// INV-12 can hold for SKUs that cartSeedSKU created with stock but without a ledger.
func invariantRecordInitialStock(t *testing.T, database *gorm.DB, actorID string, skuIDs ...string) {
	t.Helper()
	for _, skuID := range skuIDs {
		if err := database.Exec(
			`INSERT INTO inventory_adjustments (sku_id, actor_user_id, delta, on_hand_before, on_hand_after, reason)
			 SELECT sku_id, ?, on_hand, 0, on_hand, 'initial_stock' FROM inventories WHERE sku_id = ?`,
			actorID, skuID,
		).Error; err != nil {
			t.Fatalf("record initial stock: %v", err)
		}
	}
}

// invariantOffenders returns what one oracle reports, or nil when it holds.
func invariantOffenders(t *testing.T, database *gorm.DB, id string) []string {
	t.Helper()
	violations, err := verification.Check(context.Background(), database, id)
	if err != nil {
		t.Fatalf("run %s: %v", id, err)
	}
	if len(violations) == 0 {
		return nil
	}
	return violations[0].Offenders
}

func invariantExec(t *testing.T, database *gorm.DB, sql string, args ...any) {
	t.Helper()
	if err := database.Exec(sql, args...).Error; err != nil {
		t.Fatalf("exec %q: %v", sql, err)
	}
}

func TestInvariantOraclesHoldAfterPaymentAndCancellation(t *testing.T) {
	env := newCheckoutPaymentEnv(t)
	paid := env.newFixture(t, 300)
	invariantRecordInitialStock(t, env.db, paid.customer.ID, paid.saleSKU, paid.regularSKU)
	session := paid.createSession(t)
	if code, receipt := paid.event(session, "succeeded", uuid.New().String()); code != http.StatusAccepted || receipt.Result != "applied" {
		t.Fatalf("success callback = %d %+v, want 202 applied", code, receipt)
	}

	cancelled := env.newFixture(t, 300)
	invariantRecordInitialStock(t, env.db, cancelled.customer.ID, cancelled.saleSKU, cancelled.regularSKU)
	response := cancelled.customer.send(t, http.MethodPost, "/api/orders/"+cancelled.orderID+"/cancel", nil,
		cancelled.customer.csrfHeader()...)
	if response.Code != http.StatusOK {
		t.Fatalf("cancel = %d; body = %s", response.Code, response.Body.String())
	}

	if paid.orderStatus(t) != "confirmed" || cancelled.orderStatus(t) != "cancelled" {
		t.Fatalf("statuses = %s/%s, want confirmed/cancelled", paid.orderStatus(t), cancelled.orderStatus(t))
	}
	requireInvariants(t, env.db)
}

func TestInvariantOraclesReportCorruptedState(t *testing.T) {
	env := newPaymentEnv(t)
	fixture := env.newFixture(t, 300)
	invariantRecordInitialStock(t, env.db, fixture.customer.ID, fixture.saleSKU, fixture.regularSKU)
	requireInvariants(t, env.db)

	invariantExec(t, env.db, `UPDATE inventories SET reserved = reserved + 1 WHERE sku_id = ?`, fixture.regularSKU)
	if got := invariantOffenders(t, env.db, "INV-02"); !slices.Contains(got, fixture.regularSKU) {
		t.Errorf("INV-02 offenders = %v, want the SKU whose reserved has no reservation", got)
	}
	invariantExec(t, env.db, `UPDATE inventories SET reserved = reserved - 1 WHERE sku_id = ?`, fixture.regularSKU)

	invariantExec(t, env.db, `UPDATE inventories SET on_hand = on_hand + 5 WHERE sku_id = ?`, fixture.regularSKU)
	if got := invariantOffenders(t, env.db, "INV-12"); !slices.Contains(got, fixture.regularSKU) {
		t.Errorf("INV-12 offenders = %v, want the SKU whose stock changed outside the ledger", got)
	}
	invariantExec(t, env.db, `UPDATE inventories SET on_hand = on_hand - 5 WHERE sku_id = ?`, fixture.regularSKU)

	// Confirming without a verified payment event spends stock correctly but breaks INV-07.
	if err := env.db.Transaction(func(tx *gorm.DB) error {
		_, err := order.Finish(tx, fixture.orderID, order.OutcomeConfirmed)
		return err
	}); err != nil {
		t.Fatalf("confirm without payment: %v", err)
	}
	if got := invariantOffenders(t, env.db, "INV-07"); !slices.Contains(got, "unpaid_confirmed:"+fixture.orderID) {
		t.Errorf("INV-07 offenders = %v, want the order confirmed without a payment event", got)
	}
	requireInvariants(t, env.db, "INV-02", "INV-08", "INV-09", "INV-10", "INV-12")

	// A flash sale line without its usage row could never be ended again (Finish refuses the mismatch).
	invariantExec(t, env.db, `DELETE FROM flash_sale_customer_usage WHERE flash_sale_item_id = ? AND user_id = ?`,
		fixture.sale, fixture.customer.ID)
	if got := invariantOffenders(t, env.db, "INV-10"); !slices.Contains(got, "usage_missing:"+fixture.sale+"/"+fixture.customer.ID) {
		t.Errorf("INV-10 offenders = %v, want the flash sale line whose usage row is missing", got)
	}

	if _, err := verification.Check(context.Background(), env.db, "INV-99"); err == nil {
		t.Error("unknown oracle ID was accepted")
	}
}
