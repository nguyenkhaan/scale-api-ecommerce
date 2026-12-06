// Command bench-seed loads the benchmark data set into an empty, freshly migrated test database: customers that
// share one password, products with stock large enough that LOAD-01/02/04 never run out, and a running flash sale
// whose stock and quota are both scarce (LOAD-03). Products go through the catalog service, so every SKU gets its
// inventory row and opening ledger entry exactly as an admin would create it (INV-12 holds from the start).
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"cloudian/cloudian-scale/internal/config"
	"cloudian/cloudian-scale/internal/database"
	"cloudian/cloudian-scale/internal/module/catalog"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}
	if !strings.EqualFold(cfg.Env, "test") || os.Getenv("ALLOW_BENCH_SEED") != "true" {
		return errors.New("bench-seed requires ENV=test and ALLOW_BENCH_SEED=true")
	}
	s, err := loadSettings()
	if err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	db, err := database.Open(ctx, cfg.DatabaseUrl)
	if err != nil {
		return err
	}
	defer db.Close()
	orm := db.ORM().WithContext(ctx)

	var existing int64
	if err := orm.Raw(`SELECT count(*) FROM products`).Scan(&existing).Error; err != nil {
		return fmt.Errorf("count products: %w", err)
	}
	if existing > 0 {
		return errors.New("database is not empty: run `migrate reset` and `migrate up` first")
	}
	// Bench accounts use the minimum bcrypt cost: login is setup work, not a measured flow, and at the production
	// cost a few hundred logins would hold a 1-CPU API for minutes. The hash carries its cost, so login checks it as usual.
	hash, err := bcrypt.GenerateFromPassword([]byte(s.Password), bcrypt.MinCost)
	if err != nil {
		return fmt.Errorf("hash bench password: %w", err)
	}
	adminID, categoryID, err := seedAccounts(orm, s, string(hash))
	if err != nil {
		return err
	}
	catalogService, err := catalog.NewService(db.ORM())
	if err != nil {
		return err
	}
	for p := 1; p <= s.Products; p++ {
		if _, err := createProduct(ctx, catalogService, adminID, categoryID, fmt.Sprintf("BENCH-%04d", p), s.SkusPerProduct, s.OnHand, 5); err != nil {
			return err
		}
	}
	saleSKUs := make([]string, 0, s.SaleSkus)
	for p := 1; p <= s.SaleSkus; p++ {
		product, err := createProduct(ctx, catalogService, adminID, categoryID, fmt.Sprintf("SALE-%04d", p), 1, int64(s.SaleQuota), 2)
		if err != nil {
			return err
		}
		saleSKUs = append(saleSKUs, product.SKUs[0].ID)
	}
	if err := seedSale(orm, s, saleSKUs); err != nil {
		return err
	}
	log.Printf("bench data: %d customers, %d products x %d SKUs (on_hand %d), sale with %d SKUs x quota %d for %d min",
		s.Users, s.Products, s.SkusPerProduct, s.OnHand, s.SaleSkus, s.SaleQuota, s.SaleMinutes)
	return nil
}

// seedAccounts creates one admin (the ledger actor) and the customers bench-00001@bench.local... in one statement.
func seedAccounts(orm *gorm.DB, s settings, hash string) (adminID, categoryID string, err error) {
	err = orm.Transaction(func(tx *gorm.DB) error {
		if err := tx.Raw(`
			INSERT INTO users (id, email, email_normalized, password_hash, role, status)
			VALUES (gen_random_uuid(), 'bench-admin@bench.local', 'bench-admin@bench.local', ?, 'admin', 'active') RETURNING id`, hash).
			Scan(&adminID).Error; err != nil {
			return fmt.Errorf("insert bench admin: %w", err)
		}
		if err := tx.Exec(`
			INSERT INTO users (id, email, email_normalized, password_hash, role, status)
			SELECT gen_random_uuid(), format('bench-%s@bench.local', lpad(n::text, 5, '0')),
			       format('bench-%s@bench.local', lpad(n::text, 5, '0')), ?, 'customer', 'active'
			FROM generate_series(1, ?) AS n`, hash, s.Users).Error; err != nil {
			return fmt.Errorf("insert bench customers: %w", err)
		}
		if err := tx.Raw(`
			INSERT INTO categories (name, slug, is_visible) VALUES ('Bench', 'bench', true) RETURNING id`).
			Scan(&categoryID).Error; err != nil {
			return fmt.Errorf("insert bench category: %w", err)
		}
		return nil
	})
	return adminID, categoryID, err
}

func createProduct(ctx context.Context, service *catalog.Service, adminID, categoryID, code string, skus int, onHand int64, maxPerOrder int) (catalog.ProductResponse, error) {
	inputs := make([]catalog.CreateSKUInput, 0, skus)
	for i := 0; i < skus; i++ {
		variant := string(rune('A' + i))
		inputs = append(inputs, catalog.CreateSKUInput{
			Code:                code + "-" + variant,
			Attributes:          json.RawMessage(fmt.Sprintf(`{"variant":%q}`, variant)),
			RegularPrice:        100_000 + int64(i)*10_000,
			MaxQuantityPerOrder: maxPerOrder,
			InitialOnHand:       onHand,
		})
	}
	product, err := service.CreateProduct(ctx, adminID, catalog.CreateProductRequest{
		CategoryID: &categoryID, Name: "Bench " + code, Description: "Benchmark product", SKUs: inputs,
	})
	if err != nil {
		return product, fmt.Errorf("create product %s: %w", code, err)
	}
	return product, nil
}

// seedSale opens a campaign that started a minute ago, with stock equal to quota so both run out together.
func seedSale(orm *gorm.DB, s settings, skuIDs []string) error {
	return orm.Transaction(func(tx *gorm.DB) error {
		var campaignID string
		if err := tx.Raw(`
			INSERT INTO flash_sale_campaigns (name, status, starts_at, ends_at)
			VALUES ('Bench flash sale', 'scheduled', CURRENT_TIMESTAMP - interval '1 minute',
			        CURRENT_TIMESTAMP + make_interval(mins => ?)) RETURNING id`, s.SaleMinutes).Scan(&campaignID).Error; err != nil {
			return fmt.Errorf("insert bench campaign: %w", err)
		}
		for _, skuID := range skuIDs {
			if err := tx.Exec(`
				INSERT INTO flash_sale_items (campaign_id, sku_id, sale_price, quota_total, quota_reserved, quota_sold, purchase_limit)
				SELECT ?, id, regular_price * 6 / 10, ?, 0, 0, 2 FROM skus WHERE id = ?`, campaignID, s.SaleQuota, skuID).Error; err != nil {
				return fmt.Errorf("insert bench sale item: %w", err)
			}
		}
		return nil
	})
}
