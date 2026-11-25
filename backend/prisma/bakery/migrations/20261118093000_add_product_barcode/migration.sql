-- Tambahan Tahap 3: Kolom barcode opsional unik pada tabel products GANZU BAKERY POS.
-- Hanya dijalankan pada database BAKERY_DATABASE_URL (terpisah dari database Hotel lama).

-- AlterTable
ALTER TABLE "products" ADD COLUMN "barcode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "products_barcode_key" ON "products"("barcode");
CREATE UNIQUE INDEX "products_barcode_lower_idx" ON "products"(LOWER("barcode")) WHERE "barcode" IS NOT NULL;
