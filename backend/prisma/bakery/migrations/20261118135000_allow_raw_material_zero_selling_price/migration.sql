-- Stage 8.2: Perbarui CHECK constraint products_selling_price_check agar
-- RAW_MATERIAL diperbolehkan memiliki selling_price >= 0, sementara
-- FINISHED_GOOD tetap wajib memiliki selling_price > 0 di level database.

ALTER TABLE "products"
  DROP CONSTRAINT IF EXISTS "products_selling_price_check";

ALTER TABLE "products"
  ADD CONSTRAINT "products_selling_price_check"
  CHECK (
    ("product_type" = 'RAW_MATERIAL' AND "selling_price" >= 0)
    OR ("product_type" = 'FINISHED_GOOD' AND "selling_price" > 0)
  );
