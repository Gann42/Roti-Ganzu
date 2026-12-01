-- Add per-product discount configuration fields to products table (GANZU BAKERY POS).
ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "discount_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "discount_type" "discount_type" NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "discount_value" DECIMAL(12, 2) NOT NULL DEFAULT 0;

-- Guard discount integrity on products table.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_discount_value_non_negative'
  ) THEN
    ALTER TABLE "products"
      ADD CONSTRAINT "products_discount_value_non_negative"
      CHECK ("discount_value" >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_discount_percentage_max_100'
  ) THEN
    ALTER TABLE "products"
      ADD CONSTRAINT "products_discount_percentage_max_100"
      CHECK ("discount_type" <> 'PERCENTAGE' OR "discount_value" <= 100);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_discount_fixed_max_selling_price'
  ) THEN
    ALTER TABLE "products"
      ADD CONSTRAINT "products_discount_fixed_max_selling_price"
      CHECK ("discount_type" <> 'FIXED' OR "discount_value" <= "selling_price");
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'products_raw_material_discount_disabled'
  ) THEN
    ALTER TABLE "products"
      ADD CONSTRAINT "products_raw_material_discount_disabled"
      CHECK (
        "product_type" <> 'RAW_MATERIAL'
        OR ("discount_enabled" = false AND "discount_type" = 'NONE' AND "discount_value" = 0)
      );
  END IF;
END $$;
