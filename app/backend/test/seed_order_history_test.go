package backend_test

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"cloudian/cloudian-scale/internal/module/order"
	"gorm.io/gorm"
)

// Fixture IDs from cmd/seed/data.json: the customer account, a flash sale SKU and its sale item.
const (
	seedFixtureCustomerID = "10000000-0000-4000-8000-000000000002"
	seedFixtureSKUID      = "14000000-0000-4000-8000-000000000001"
	seedFixtureSaleItemID = "17000000-0000-4000-8000-000000000001"
	seedFixtureSalePrice  = int64(590_000)
)

// seedCommand builds cmd/seed once and returns a runner aimed at the isolated integration schema.
func seedCommand(t *testing.T) func() (string, error) {
	t.Helper()
	binary := filepath.Join(t.TempDir(), "seed")
	if runtime.GOOS == "windows" {
		binary += ".exe"
	}
	build := exec.Command("go", "build", "-o", binary, "./cmd/seed")
	build.Dir = ".."
	if output, err := build.CombinedOutput(); err != nil {
		t.Fatalf("build seed command: %v\n%s", err, output)
	}
	integrationSchemaState.Lock()
	connectionString := integrationSchemaState.connectionString
	integrationSchemaState.Unlock()
	return func() (string, error) {
		command := exec.Command(binary)
		command.Dir = t.TempDir() // no .env here, so only the variables below configure the run
		command.Env = append(os.Environ(), "DATABASE_URL="+connectionString, "TEST_DATABASE_URL="+connectionString, "ENV=test", "ALLOW_SEED=true")
		output, err := command.CombinedOutput()
		return string(output), err
	}
}

func TestSeedRefusesHeldFixtureStockAndKeepsConfirmedHistory(t *testing.T) {
	database := openIntegrationDatabase(t).ORM()
	runSeed := seedCommand(t)
	if output, err := runSeed(); err != nil {
		t.Fatalf("first seed: %v\n%s", err, output)
	}
	requireInvariants(t, database)

	orderID := lifecycleSeedPendingOrder(t, database, seedFixtureCustomerID, 300, lifecycleLine{
		SKUID: seedFixtureSKUID, Quantity: 1, UnitPrice: seedFixtureSalePrice, FlashSaleItemID: seedFixtureSaleItemID,
	})
	output, err := runSeed()
	if err == nil || !strings.Contains(output, "still hold fixture stock") {
		t.Fatalf("reseed over a held order = %v\n%s\nwant a refusal", err, output)
	}
	requireInvariants(t, database)

	if err := database.Transaction(func(tx *gorm.DB) error {
		_, err := order.Finish(tx, orderID, order.OutcomeConfirmed)
		return err
	}); err != nil {
		t.Fatalf("confirm fixture order: %v", err)
	}
	lifecycleMarkPaid(t, database, orderID)
	if output, err := runSeed(); err != nil {
		t.Fatalf("reseed after a confirmed order: %v\n%s", err, output)
	}
	var sold struct{ QuotaSold, UsageSold, OnHand int64 }
	database.Raw(`SELECT f.quota_sold, u.sold_quantity AS usage_sold, i.on_hand FROM flash_sale_items f
		JOIN flash_sale_customer_usage u ON u.flash_sale_item_id = f.id AND u.user_id = ?
		JOIN inventories i ON i.sku_id = f.sku_id WHERE f.id = ?`, seedFixtureCustomerID, seedFixtureSaleItemID).Scan(&sold)
	if sold.QuotaSold != 1 || sold.UsageSold != 1 || sold.OnHand != 40 {
		t.Errorf("after reseed quota_sold/usage_sold/on_hand = %+v, want 1/1 and fixture stock 40", sold)
	}
	requireInvariants(t, database)
}
