-- Migrasi aditif Fitur PPN (Pajak) ON/OFF — GANZU BAKERY POS.
-- 1. Menambahkan flag tax_enabled (default false) pada store_settings & default tarif PPN awal 11%.
-- 2. Menambahkan snapshot status & persentase PPN (tax_enabled, tax_rate) pada sales.
-- Aman & non-destruktif terhadap data transaksi historis.

-- AlterTable store_settings
ALTER TABLE "store_settings"
  ADD COLUMN "tax_enabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "store_settings"
  ALTER COLUMN "tax_rate" SET DEFAULT 11;

-- Pastikan baris store_settings eksisting yang belum mengatur tarif (0%) memakai tarif awal 11% (tetap NONAKTIF).
UPDATE "store_settings"
  SET "tax_rate" = 11
  WHERE "tax_rate" = 0 AND "tax_enabled" = false;

-- AlterTable sales (snapshot PPN per transaksi)
ALTER TABLE "sales"
  ADD COLUMN "tax_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "tax_rate" DECIMAL(5,2) NOT NULL DEFAULT 0;

-- Sinkronkan data historis bila sebelumnya sudah ada transaksi dengan nominal tax > 0
UPDATE "sales"
  SET "tax_enabled" = true
  WHERE "tax" > 0;

-- Hardening constraint rentang persentase PPN snapshot pada sales
ALTER TABLE "sales"
  ADD CONSTRAINT "sales_tax_rate_check" CHECK ("tax_rate" >= 0 AND "tax_rate" <= 100);
