-- Migrasi incremental Tahap 6: Kolom nullable cost_price_snapshot pada sale_items.
-- Menyimpan snapshot harga modal terverifikasi saat transaksi dibuat tanpa mengubah data transaksi lama.
-- Hanya dijalankan pada BAKERY_DATABASE_URL (terpisah dari database Hotel lama).

-- AlterTable
ALTER TABLE "sale_items" ADD COLUMN "cost_price_snapshot" DECIMAL(12,2);
