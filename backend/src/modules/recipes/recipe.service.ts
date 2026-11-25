import crypto from "node:crypto";

import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";
import { ApiError } from "../../utils/api-error.js";
import { formatJakartaDate } from "../../utils/jakarta-time.js";
import type {
  CreateRecipeInput,
  ListRecipesQuery,
  RecipeItemInput,
  UpdateRecipeInput,
  UpdateRecipeStatusInput,
} from "./recipe.schema.js";

const TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 15_000,
} as const;

export type CostSourceType =
  | "LATEST_PURCHASE"
  | "PRODUCT_COST_PRICE"
  | "UNAVAILABLE";

export type RecipeCostCoverage = "COMPLETE" | "PARTIAL" | "UNAVAILABLE";

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function generateRecipeCode(): string {
  const datePart = formatJakartaDate().replace(/-/g, "");
  const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `RCP-${datePart}-${randomHex}`;
}

const recipeDetailInclude = {
  product: {
    select: {
      id: true,
      sku: true,
      name: true,
      productType: true,
      unit: true,
      costPrice: true,
      sellingPrice: true,
      stock: true,
      isActive: true,
      category: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
  creator: {
    select: { id: true, name: true, role: true },
  },
  updater: {
    select: { id: true, name: true, role: true },
  },
  items: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      ingredient: {
        select: {
          id: true,
          sku: true,
          name: true,
          productType: true,
          unit: true,
          costPrice: true,
          stock: true,
          minStock: true,
          isActive: true,
        },
      },
    },
  },
  _count: {
    select: {
      productions: true,
    },
  },
} satisfies BakeryPrisma.RecipeInclude;

type RecipeWithRelations = BakeryPrisma.RecipeGetPayload<{
  include: typeof recipeDetailInclude;
}>;

export interface RecipeItemDTO {
  id: string;
  ingredientId: string;
  ingredientSku: string;
  ingredientName: string;
  ingredientIsActive: boolean;
  quantity: number;
  unit: string;
  currentStock: number;
  minStock: number;
  estimatedUnitCost: number;
  costSource: CostSourceType;
  estimatedLineCost: number;
  maxBatchesFromStock: number;
  notes: string | null;
}

export interface RecipeDTO {
  id: string;
  code: string;
  productId: string;
  name: string;
  yieldQuantity: number;
  version: number;
  notes: string | null;
  isActive: boolean;
  product: {
    id: string;
    sku: string;
    name: string;
    productType: "FINISHED_GOOD" | "RAW_MATERIAL";
    unit: string;
    costPrice: number;
    sellingPrice: number;
    stock: number;
    isActive: boolean;
    category: {
      id: string;
      name: string;
    };
  };
  creator: {
    id: string;
    name: string;
    role: string;
  };
  updater: {
    id: string;
    name: string;
    role: string;
  } | null;
  items: RecipeItemDTO[];
  itemsCount: number;
  productionsCount: number;
  estimatedBatchCost: number;
  estimatedUnitHpp: number;
  estimatedMarginPerUnit: number;
  estimatedMarginPercent: number;
  costCoverage: RecipeCostCoverage;
  missingCostItemsCount: number;
  maxProducibleBatches: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Mengambil harga beli terbaru yang benar-benar sudah diterima (PurchaseReceiptItem)
 * per bahan baku dalam satu batch query tanpa N+1.
 */
async function loadLatestPurchaseCostMap(
  ingredientIds: string[],
): Promise<Map<string, number>> {
  const uniqueIds = Array.from(new Set(ingredientIds));
  const map = new Map<string, number>();
  if (uniqueIds.length === 0) return map;

  const db = getBakeryPrisma();
  const rows = await db.purchaseReceiptItem.findMany({
    where: {
      productId: { in: uniqueIds },
      unitCost: { gt: 0 },
    },
    distinct: ["productId"],
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      productId: true,
      unitCost: true,
    },
  });

  for (const row of rows) {
    const val = Number(row.unitCost);
    if (Number.isFinite(val) && val > 0) {
      map.set(row.productId, roundMoney(val));
    }
  }

  return map;
}

function mapRecipe(
  row: RecipeWithRelations,
  latestPurchaseCostMap: Map<string, number>,
): RecipeDTO {
  const mappedItems: RecipeItemDTO[] = row.items.map((item) => {
    const latestPurchaseCost = latestPurchaseCostMap.get(item.ingredientId);
    const hasPurchaseCost =
      latestPurchaseCost !== undefined && latestPurchaseCost > 0;
    const productMasterCost = roundMoney(Number(item.ingredient.costPrice ?? 0));
    const hasMasterCost = Number.isFinite(productMasterCost) && productMasterCost > 0;

    let estimatedUnitCost = 0;
    let costSource: CostSourceType = "UNAVAILABLE";
    if (hasPurchaseCost) {
      estimatedUnitCost = latestPurchaseCost;
      costSource = "LATEST_PURCHASE";
    } else if (hasMasterCost) {
      estimatedUnitCost = productMasterCost;
      costSource = "PRODUCT_COST_PRICE";
    }

    const estimatedLineCost = roundMoney(item.quantity * estimatedUnitCost);
    const maxBatchesFromStock =
      item.quantity > 0 ? Math.floor(item.ingredient.stock / item.quantity) : 0;

    return {
      id: item.id,
      ingredientId: item.ingredientId,
      ingredientSku: item.ingredient.sku,
      ingredientName: item.ingredient.name,
      ingredientIsActive: item.ingredient.isActive,
      quantity: item.quantity,
      unit: item.unit,
      currentStock: item.ingredient.stock,
      minStock: item.ingredient.minStock,
      estimatedUnitCost,
      costSource,
      estimatedLineCost,
      maxBatchesFromStock,
      notes: item.notes,
    };
  });

  const missingCostItemsCount = mappedItems.filter(
    (item) => item.costSource === "UNAVAILABLE",
  ).length;
  const costCoverage: RecipeCostCoverage =
    mappedItems.length === 0 || missingCostItemsCount === mappedItems.length
      ? "UNAVAILABLE"
      : missingCostItemsCount > 0
        ? "PARTIAL"
        : "COMPLETE";

  const estimatedBatchCost = roundMoney(
    mappedItems.reduce((sum, item) => sum + item.estimatedLineCost, 0),
  );
  const estimatedUnitHpp =
    row.yieldQuantity > 0
      ? roundMoney(estimatedBatchCost / row.yieldQuantity)
      : 0;
  const sellingPrice = roundMoney(Number(row.product.sellingPrice));
  const estimatedMarginPerUnit = roundMoney(sellingPrice - estimatedUnitHpp);
  const estimatedMarginPercent =
    sellingPrice > 0
      ? roundMoney((estimatedMarginPerUnit / sellingPrice) * 100)
      : 0;
  const maxProducibleBatches =
    mappedItems.length > 0
      ? Math.min(...mappedItems.map((item) => item.maxBatchesFromStock))
      : 0;

  return {
    id: row.id,
    code: row.code,
    productId: row.productId,
    name: row.name,
    yieldQuantity: row.yieldQuantity,
    version: row.version,
    notes: row.notes,
    isActive: row.isActive,
    product: {
      id: row.product.id,
      sku: row.product.sku,
      name: row.product.name,
      productType: row.product.productType,
      unit: row.product.unit,
      costPrice: roundMoney(Number(row.product.costPrice)),
      sellingPrice,
      stock: row.product.stock,
      isActive: row.product.isActive,
      category: row.product.category,
    },
    creator: row.creator,
    updater: row.updater,
    items: mappedItems,
    itemsCount: mappedItems.length,
    productionsCount: row._count.productions,
    estimatedBatchCost,
    estimatedUnitHpp,
    estimatedMarginPerUnit,
    estimatedMarginPercent,
    costCoverage,
    missingCostItemsCount,
    maxProducibleBatches,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Validasi daftar bahan baku resep:
 * - Semua ingredientId harus ada di tabel products.
 * - Semua bahan baku wajib bertipe RAW_MATERIAL (bukan FINISHED_GOOD).
 * - Semua bahan baku wajib berstatus aktif.
 * - Tidak boleh sama dengan productId produk jadi.
 * - Satuan (unit) wajib konsisten dengan satuan dasar bahan baku (ingredient.unit)
 *   agar konversi stok dan estimasi HPP selalu akurat.
 */
async function validateAndResolveIngredients(
  productId: string,
  items: RecipeItemInput[],
) {
  const db = getBakeryPrisma();
  const ingredientIds = items.map((i) => i.ingredientId);

  const products = await db.product.findMany({
    where: { id: { in: ingredientIds } },
    select: {
      id: true,
      sku: true,
      name: true,
      productType: true,
      unit: true,
      isActive: true,
    },
  });

  const productMap = new Map(products.map((p) => [p.id, p]));

  return items.map((item) => {
    if (item.ingredientId === productId) {
      throw ApiError.badRequest(
        "Produk jadi tidak dapat digunakan sebagai bahan baku untuk resepnya sendiri.",
      );
    }

    const ingredient = productMap.get(item.ingredientId);
    if (!ingredient) {
      throw ApiError.notFound(
        `Bahan baku dengan ID "${item.ingredientId}" tidak ditemukan.`,
      );
    }

    if (ingredient.productType !== "RAW_MATERIAL") {
      throw ApiError.badRequest(
        `Produk "${ingredient.name}" bertipe Produk Jadi (FINISHED_GOOD) dan tidak dapat digunakan sebagai bahan baku resep.`,
      );
    }

    if (!ingredient.isActive) {
      throw ApiError.badRequest(
        `Bahan baku "${ingredient.name}" sedang nonaktif dan tidak dapat ditambahkan ke resep.`,
      );
    }

    const baseUnit = ingredient.unit.trim();
    if (!baseUnit) {
      throw ApiError.badRequest(
        `Bahan baku "${ingredient.name}" belum memiliki satuan dasar yang valid.`,
      );
    }

    const requestedUnit = item.unit?.trim();
    if (
      requestedUnit &&
      requestedUnit.toLowerCase() !== baseUnit.toLowerCase()
    ) {
      throw ApiError.badRequest(
        `Satuan bahan baku "${ingredient.name}" harus sesuai satuan dasarnya ("${baseUnit}"), bukan "${requestedUnit}".`,
      );
    }

    return {
      ingredientId: ingredient.id,
      quantity: item.quantity,
      unit: baseUnit,
      notes: item.notes ?? null,
    };
  });
}

export async function listRecipes(query: ListRecipesQuery) {
  const { q, productId, isActive, page, pageSize } = query;
  const skip = (page - 1) * pageSize;

  if (!isBakeryDatabaseConfigured()) {
    return {
      recipes: [] as RecipeDTO[],
      meta: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        summary: {
          totalRecipes: 0,
          activeRecipes: 0,
          inactiveRecipes: 0,
          finishedGoodsWithoutRecipe: 0,
        },
        bakeryDatabaseReady: false,
      },
    };
  }

  const db = getBakeryPrisma();

  const where: BakeryPrisma.RecipeWhereInput = {
    ...(productId ? { productId } : {}),
    ...(isActive !== undefined ? { isActive } : {}),
    ...(q
      ? {
          OR: [
            { code: { contains: q, mode: "insensitive" } },
            { name: { contains: q, mode: "insensitive" } },
            { product: { name: { contains: q, mode: "insensitive" } } },
            { product: { sku: { contains: q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [rows, total, totalRecipes, activeRecipes, finishedGoodsWithoutRecipe] =
    await Promise.all([
      db.recipe.findMany({
        where,
        include: recipeDetailInclude,
        orderBy: [{ isActive: "desc" }, { updatedAt: "desc" }],
        skip,
        take: pageSize,
      }),
      db.recipe.count({ where }),
      db.recipe.count(),
      db.recipe.count({ where: { isActive: true } }),
      db.product.count({
        where: {
          productType: "FINISHED_GOOD",
          isActive: true,
          recipe: { is: null },
        },
      }),
    ]);

  const allIngredientIds = rows.flatMap((r) =>
    r.items.map((item) => item.ingredientId),
  );
  const latestPurchaseCostMap = await loadLatestPurchaseCostMap(allIngredientIds);

  return {
    recipes: rows.map((row) => mapRecipe(row, latestPurchaseCostMap)),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      summary: {
        totalRecipes,
        activeRecipes,
        inactiveRecipes: Math.max(0, totalRecipes - activeRecipes),
        finishedGoodsWithoutRecipe,
      },
      bakeryDatabaseReady: true,
    },
  };
}

export async function getRecipeById(id: string): Promise<RecipeDTO> {
  const db = requireBakeryPrisma("detail resep produk");

  const row = await db.recipe.findUnique({
    where: { id },
    include: recipeDetailInclude,
  });

  if (!row) {
    throw ApiError.notFound("Resep produk tidak ditemukan.");
  }

  const latestPurchaseCostMap = await loadLatestPurchaseCostMap(
    row.items.map((i) => i.ingredientId),
  );
  return mapRecipe(row, latestPurchaseCostMap);
}

export async function getRecipeByProductId(
  productId: string,
): Promise<RecipeDTO> {
  const db = requireBakeryPrisma("detail resep berdasarkan produk");

  const row = await db.recipe.findUnique({
    where: { productId },
    include: recipeDetailInclude,
  });

  if (!row) {
    throw ApiError.notFound("Produk ini belum memiliki resep terdaftar.");
  }

  const latestPurchaseCostMap = await loadLatestPurchaseCostMap(
    row.items.map((i) => i.ingredientId),
  );
  return mapRecipe(row, latestPurchaseCostMap);
}

export async function createRecipe(
  input: CreateRecipeInput,
  actorId: string,
): Promise<RecipeDTO> {
  const db = requireBakeryPrisma("pembuatan resep produk");

  const [product, existingRecipe] = await Promise.all([
    db.product.findUnique({
      where: { id: input.productId },
      select: {
        id: true,
        sku: true,
        name: true,
        productType: true,
        isActive: true,
      },
    }),
    db.recipe.findUnique({
      where: { productId: input.productId },
      select: { id: true, code: true },
    }),
  ]);

  if (!product) {
    throw ApiError.notFound("Produk jadi yang dipilih tidak ditemukan.");
  }

  if (product.productType !== "FINISHED_GOOD") {
    throw ApiError.badRequest(
      `Resep hanya dapat dibuat untuk Produk Jadi (FINISHED_GOOD). "${product.name}" bertipe Bahan Baku (RAW_MATERIAL).`,
    );
  }

  if (existingRecipe) {
    throw ApiError.conflict(
      `Produk "${product.name}" sudah memiliki resep (${existingRecipe.code}). Gunakan fitur edit resep untuk memperbaruinya.`,
    );
  }

  const resolvedItems = await validateAndResolveIngredients(
    product.id,
    input.items,
  );

  const code = generateRecipeCode();

  const created = await db.$transaction(
    async (tx) => {
      const recipe = await tx.recipe.create({
        data: {
          code,
          productId: product.id,
          name: input.name,
          yieldQuantity: input.yieldQuantity,
          version: 1,
          notes: input.notes ?? null,
          isActive: input.isActive ?? true,
          createdBy: actorId,
          updatedBy: actorId,
          items: {
            create: resolvedItems,
          },
        },
        include: recipeDetailInclude,
      });

      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: "CREATE_RECIPE",
          entity: "recipe",
          entityId: recipe.id,
          description: `Membuat resep ${recipe.code} "${recipe.name}" untuk produk "${product.name}" (${resolvedItems.length} bahan baku, hasil ${recipe.yieldQuantity}/batch)`,
        },
      });

      return recipe;
    },
    TX_OPTIONS,
  );

  const latestPurchaseCostMap = await loadLatestPurchaseCostMap(
    created.items.map((i) => i.ingredientId),
  );
  return mapRecipe(created, latestPurchaseCostMap);
}

export async function updateRecipe(
  id: string,
  input: UpdateRecipeInput,
  actorId: string,
): Promise<RecipeDTO> {
  const db = requireBakeryPrisma("pembaruan resep produk");

  const existing = await db.recipe.findUnique({
    where: { id },
    include: {
      product: {
        select: { id: true, name: true, productType: true },
      },
    },
  });

  if (!existing) {
    throw ApiError.notFound("Resep produk tidak ditemukan.");
  }

  if (input.productId && input.productId !== existing.productId) {
    throw ApiError.badRequest(
      "Produk jadi pada resep tidak dapat diganti setelah resep dibuat agar riwayat produksi tetap konsisten.",
    );
  }

  const resolvedItems = await validateAndResolveIngredients(
    existing.productId,
    input.items,
  );

  const updated = await db.$transaction(
    async (tx) => {
      await tx.recipeItem.deleteMany({
        where: { recipeId: id },
      });

      const recipe = await tx.recipe.update({
        where: { id },
        data: {
          name: input.name,
          yieldQuantity: input.yieldQuantity,
          version: { increment: 1 },
          notes: input.notes ?? null,
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedBy: actorId,
          items: {
            create: resolvedItems,
          },
        },
        include: recipeDetailInclude,
      });

      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: "UPDATE_RECIPE",
          entity: "recipe",
          entityId: recipe.id,
          description: `Memperbarui resep ${recipe.code} "${recipe.name}" menjadi v${recipe.version} (${resolvedItems.length} bahan baku, hasil ${recipe.yieldQuantity}/batch)`,
        },
      });

      return recipe;
    },
    TX_OPTIONS,
  );

  const latestPurchaseCostMap = await loadLatestPurchaseCostMap(
    updated.items.map((i) => i.ingredientId),
  );
  return mapRecipe(updated, latestPurchaseCostMap);
}

export async function updateRecipeStatus(
  id: string,
  input: UpdateRecipeStatusInput,
  actorId: string,
): Promise<RecipeDTO> {
  const db = requireBakeryPrisma("perubahan status resep produk");

  const existing = await db.recipe.findUnique({
    where: { id },
    select: { id: true, code: true, name: true, isActive: true },
  });

  if (!existing) {
    throw ApiError.notFound("Resep produk tidak ditemukan.");
  }

  const updated = await db.$transaction(
    async (tx) => {
      const recipe = await tx.recipe.update({
        where: { id },
        data: {
          isActive: input.isActive,
          updatedBy: actorId,
        },
        include: recipeDetailInclude,
      });

      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: input.isActive ? "ACTIVATE_RECIPE" : "DEACTIVATE_RECIPE",
          entity: "recipe",
          entityId: recipe.id,
          description: `${input.isActive ? "Mengaktifkan" : "Menonaktifkan"} resep ${recipe.code} "${recipe.name}"`,
        },
      });

      return recipe;
    },
    TX_OPTIONS,
  );

  const latestPurchaseCostMap = await loadLatestPurchaseCostMap(
    updated.items.map((i) => i.ingredientId),
  );
  return mapRecipe(updated, latestPurchaseCostMap);
}

export async function deleteRecipe(
  id: string,
  actorId: string,
): Promise<{ id: string; code: string; name: string }> {
  const db = requireBakeryPrisma("penghapusan resep produk");

  const existing = await db.recipe.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      name: true,
      _count: {
        select: {
          productions: true,
        },
      },
    },
  });

  if (!existing) {
    throw ApiError.notFound("Resep produk tidak ditemukan.");
  }

  if (existing._count.productions > 0) {
    throw ApiError.conflict(
      `Resep ${existing.code} "${existing.name}" tidak dapat dihapus karena sudah memiliki ${existing._count.productions} riwayat produksi. Nonaktifkan resep sebagai gantinya.`,
    );
  }

  await db.$transaction(
    async (tx) => {
      await tx.recipe.delete({
        where: { id },
      });

      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: "DELETE_RECIPE",
          entity: "recipe",
          entityId: existing.id,
          description: `Menghapus resep ${existing.code} "${existing.name}"`,
        },
      });
    },
    TX_OPTIONS,
  );

  return {
    id: existing.id,
    code: existing.code,
    name: existing.name,
  };
}
