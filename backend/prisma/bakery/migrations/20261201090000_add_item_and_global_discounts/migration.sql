-- Migrasi aditif Fitur Diskon Per Item & Diskon Global — GANZU BAKERY POS.
-- 1. Menambahkan enum discount_type (NONE, PERCENTAGE, FIXED).
-- 2. Menambahkan batas diskon Kasir pada store_settings.
-- 3. Menambahkan snapshot diskon item & diskon global serta dasar pengenaan PPN pada sales dan sale_items.
-- Aman & non-destruktif terhadap data transaksi historis.

-- CreateEnum
CREATE TYPE "discount_type" AS ENUM ('NONE', 'PERCENTAGE', 'FIXED');

-- AlterTable store_settings
ALTER TABLE "store_settings"
  ADD COLUMN "cashier_max_discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 20,
  ADD COLUMN "cashier_max_discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 50000;

ALTER TABLE "store_settings"
  ADD CONSTRAINT "store_settings_cashier_max_discount_percent_check"
    CHECK ("cashier_max_discount_percent" >= 0 AND "cashier_max_discount_percent" <= 100),
  ADD CONSTRAINT "store_settings_cashier_max_discount_amount_check"
    CHECK ("cashier_max_discount_amount" >= 0);

-- AlterTable sales
ALTER TABLE "sales"
  ADD COLUMN "item_discount_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "subtotal_after_item_discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "global_discount_type" "discount_type" NOT NULL DEFAULT 'NONE',
  ADD COLUMN "global_discount_value" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "global_discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "taxable_amount" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- Backfill transaksi lama secara akurat tanpa mengubah nilai historis
UPDATE "sales"
  SET
    "subtotal_after_item_discount" = "subtotal",
    "global_discount_type" = CASE WHEN "discount" > 0 THEN 'FIXED'::"discount_type" ELSE 'NONE'::"discount_type" END,
    "global_discount_value" = "discount",
    "global_discount_amount" = "discount",
    "taxable_amount" = GREATEST(0, "subtotal" - "discount");

ALTER TABLE "sales"
  ADD CONSTRAINT "sales_item_discount_total_check" CHECK ("item_discount_total" >= 0),
  ADD CONSTRAINT "sales_subtotal_after_item_discount_check" CHECK ("subtotal_after_item_discount" >= 0),
  ADD CONSTRAINT "sales_global_discount_value_check" CHECK ("global_discount_value" >= 0),
  ADD CONSTRAINT "sales_global_discount_amount_check" CHECK ("global_discount_amount" >= 0),
  ADD CONSTRAINT "sales_taxable_amount_check" CHECK ("taxable_amount" >= 0);

-- AlterTable sale_items
ALTER TABLE "sale_items"
  ADD COLUMN "discount_type" "discount_type" NOT NULL DEFAULT 'NONE',
  ADD COLUMN "discount_value" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "net_subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0;

UPDATE "sale_items"
  SET
    "discount_type" = CASE WHEN "discount" > 0 THEN 'FIXED'::"discount_type" ELSE 'NONE'::"discount_type" END,
    "discount_value" = "discount",
    "net_subtotal" = GREATEST(0, "subtotal" - "discount");

ALTER TABLE "sale_items"
  ADD CONSTRAINT "sale_items_discount_value_check" CHECK ("discount_value" >= 0),
  ADD CONSTRAINT "sale_items_net_subtotal_check" CHECK ("net_subtotal" >= 0);
