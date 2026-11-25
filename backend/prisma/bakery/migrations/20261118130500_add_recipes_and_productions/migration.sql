-- Incremental Migration Stage 8.1: ProductType, Recipes, & Immutable Production Snapshots
-- Strictly additive — preserves all Stage 1-7 tables, enums, Int stock types, and historical data.

-- CreateEnum
CREATE TYPE "product_type" AS ENUM ('FINISHED_GOOD', 'RAW_MATERIAL');

-- AlterTable: default FINISHED_GOOD guarantees all existing products remain finished goods
ALTER TABLE "products" ADD COLUMN "product_type" "product_type" NOT NULL DEFAULT 'FINISHED_GOOD';

-- CreateTable: recipes
CREATE TABLE "recipes" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "yield_quantity" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT NOT NULL,
    "updated_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recipes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "recipes_yield_quantity_positive" CHECK ("yield_quantity" > 0),
    CONSTRAINT "recipes_version_positive" CHECK ("version" >= 1)
);

-- CreateTable: recipe_items
CREATE TABLE "recipe_items" (
    "id" TEXT NOT NULL,
    "recipe_id" TEXT NOT NULL,
    "ingredient_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recipe_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "recipe_items_quantity_positive" CHECK ("quantity" > 0),
    CONSTRAINT "recipe_items_unit_non_empty" CHECK (char_length(trim("unit")) > 0)
);

-- CreateTable: productions (immutable snapshot; cannot be deleted casually when ingredients exist)
CREATE TABLE "productions" (
    "id" TEXT NOT NULL,
    "production_number" TEXT NOT NULL,
    "idempotency_key" TEXT,
    "recipe_id" TEXT NOT NULL,
    "recipe_version" INTEGER NOT NULL,
    "recipe_name_snapshot" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "product_sku" TEXT NOT NULL,
    "product_name" TEXT NOT NULL,
    "product_unit" TEXT NOT NULL,
    "batch_count" INTEGER NOT NULL,
    "yield_per_batch" INTEGER NOT NULL,
    "produced_quantity" INTEGER NOT NULL,
    "add_to_finished_stock" BOOLEAN NOT NULL DEFAULT true,
    "finished_stock_before" INTEGER,
    "finished_stock_after" INTEGER,
    "total_ingredient_cost" DECIMAL(12,2) NOT NULL,
    "unit_production_cost" DECIMAL(12,2) NOT NULL,
    "produced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "productions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "productions_recipe_version_positive" CHECK ("recipe_version" >= 1),
    CONSTRAINT "productions_batch_count_positive" CHECK ("batch_count" > 0),
    CONSTRAINT "productions_yield_per_batch_positive" CHECK ("yield_per_batch" > 0),
    CONSTRAINT "productions_produced_quantity_math" CHECK ("produced_quantity" > 0 AND "produced_quantity" = "batch_count" * "yield_per_batch"),
    CONSTRAINT "productions_finished_stock_consistency" CHECK (
        ("add_to_finished_stock" = false AND "finished_stock_before" IS NULL AND "finished_stock_after" IS NULL)
        OR
        ("add_to_finished_stock" = true AND "finished_stock_before" IS NOT NULL AND "finished_stock_after" IS NOT NULL AND "finished_stock_before" >= 0 AND "finished_stock_after" = "finished_stock_before" + "produced_quantity")
    ),
    CONSTRAINT "productions_costs_non_negative" CHECK ("total_ingredient_cost" >= 0 AND "unit_production_cost" >= 0)
);

-- CreateTable: production_ingredients (immutable ingredient usage & HPP cost snapshot)
CREATE TABLE "production_ingredients" (
    "id" TEXT NOT NULL,
    "production_id" TEXT NOT NULL,
    "ingredient_id" TEXT NOT NULL,
    "ingredient_sku" TEXT NOT NULL,
    "ingredient_name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity_per_batch" INTEGER NOT NULL,
    "total_quantity_used" INTEGER NOT NULL,
    "unit_cost_snapshot" DECIMAL(12,2) NOT NULL,
    "cost_source" TEXT NOT NULL,
    "total_cost" DECIMAL(12,2) NOT NULL,
    "stock_before" INTEGER NOT NULL,
    "stock_after" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_ingredients_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "production_ingredients_qty_positive" CHECK ("quantity_per_batch" > 0 AND "total_quantity_used" > 0),
    CONSTRAINT "production_ingredients_unit_non_empty" CHECK (char_length(trim("unit")) > 0),
    CONSTRAINT "production_ingredients_cost_non_negative" CHECK ("unit_cost_snapshot" >= 0 AND "total_cost" >= 0),
    CONSTRAINT "production_ingredients_cost_source_valid" CHECK ("cost_source" IN ('LATEST_PURCHASE', 'PRODUCT_COST_PRICE')),
    CONSTRAINT "production_ingredients_stock_math" CHECK ("stock_before" >= "total_quantity_used" AND "stock_after" = "stock_before" - "total_quantity_used" AND "stock_after" >= 0)
);

-- CreateIndex
CREATE INDEX "products_product_type_is_active_idx" ON "products"("product_type", "is_active");

CREATE UNIQUE INDEX "recipes_code_key" ON "recipes"("code");
CREATE UNIQUE INDEX "recipes_product_id_key" ON "recipes"("product_id");
CREATE INDEX "recipes_is_active_idx" ON "recipes"("is_active");
CREATE INDEX "recipes_created_by_idx" ON "recipes"("created_by");
CREATE INDEX "recipes_updated_by_idx" ON "recipes"("updated_by");

CREATE UNIQUE INDEX "recipe_items_recipe_id_ingredient_id_key" ON "recipe_items"("recipe_id", "ingredient_id");
CREATE INDEX "recipe_items_recipe_id_idx" ON "recipe_items"("recipe_id");
CREATE INDEX "recipe_items_ingredient_id_idx" ON "recipe_items"("ingredient_id");

CREATE UNIQUE INDEX "productions_production_number_key" ON "productions"("production_number");
CREATE UNIQUE INDEX "productions_idempotency_key_key" ON "productions"("idempotency_key");
CREATE INDEX "productions_recipe_id_produced_at_idx" ON "productions"("recipe_id", "produced_at");
CREATE INDEX "productions_product_id_produced_at_idx" ON "productions"("product_id", "produced_at");
CREATE INDEX "productions_produced_at_idx" ON "productions"("produced_at");
CREATE INDEX "productions_created_by_idx" ON "productions"("created_by");

CREATE UNIQUE INDEX "production_ingredients_production_id_ingredient_id_key" ON "production_ingredients"("production_id", "ingredient_id");
CREATE INDEX "production_ingredients_production_id_idx" ON "production_ingredients"("production_id");
CREATE INDEX "production_ingredients_ingredient_id_idx" ON "production_ingredients"("ingredient_id");

-- AddForeignKey
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "recipe_items" ADD CONSTRAINT "recipe_items_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recipe_items" ADD CONSTRAINT "recipe_items_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "productions" ADD CONSTRAINT "productions_recipe_id_fkey" FOREIGN KEY ("recipe_id") REFERENCES "recipes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "productions" ADD CONSTRAINT "productions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "productions" ADD CONSTRAINT "productions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ON DELETE RESTRICT protects recorded production snapshots from accidental deletion without audited reversal
ALTER TABLE "production_ingredients" ADD CONSTRAINT "production_ingredients_production_id_fkey" FOREIGN KEY ("production_id") REFERENCES "productions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "production_ingredients" ADD CONSTRAINT "production_ingredients_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
