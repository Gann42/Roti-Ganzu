import crypto from "node:crypto";

import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";
import { ApiError } from "../../utils/api-error.js";
import {
  formatJakartaDate,
  jakartaDateRangeToUtc,
} from "../../utils/jakarta-time.js";
import type {
  CreateProductionInput,
  ListProductionsQuery,
  PreviewProductionQuery,
} from "./production.schema.js";

const TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 15_000,
} as const;

export type ProductionCostSource =
  | "LATEST_PURCHASE"
  | "PRODUCT_COST_PRICE"
  | "UNAVAILABLE";

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function generateProductionNumber(): string {
  const datePart = formatJakartaDate().replace(/-/g, "");
  const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PRD-${datePart}-${randomHex}`;
}

function parseProducedAt(raw: string | null | undefined): Date {
  if (!raw) return new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T12:00:00.000+07:00`);
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw ApiError.badRequest("Format tanggal produksi tidak valid.");
  }
  return parsed;
}

function resolveBatchAndOutput(
  yieldQuantity: number,
  batchCount?: number,
  targetQuantity?: number,
  productUnit = "pcs",
): { batchCount: number; producedQuantity: number } {
  if (yieldQuantity <= 0) {
    throw ApiError.badRequest("Hasil per batch resep tidak valid.");
  }

  if (batchCount !== undefined && targetQuantity !== undefined) {
    const expected = batchCount * yieldQuantity;
    if (targetQuantity !== expected) {
      throw ApiError.badRequest(
        `Jumlah target produksi (${targetQuantity} ${productUnit}) tidak sesuai dengan ${batchCount} batch × ${yieldQuantity} ${productUnit} (${expected} ${productUnit}).`,
      );
    }
    return { batchCount, producedQuantity: expected };
  }

  if (targetQuantity !== undefined) {
    if (targetQuantity % yieldQuantity !== 0) {
      throw ApiError.badRequest(
        `Jumlah produksi (${targetQuantity} ${productUnit}) harus kelipatan dari hasil 1 batch resep (${yieldQuantity} ${productUnit}) agar pemakaian bahan baku tetap presisi.`,
      );
    }
    const derivedBatch = targetQuantity / yieldQuantity;
    return { batchCount: derivedBatch, producedQuantity: targetQuantity };
  }

  const resolvedBatch = batchCount ?? 1;
  return {
    batchCount: resolvedBatch,
    producedQuantity: resolvedBatch * yieldQuantity,
  };
}

interface LockedProductRow {
  id: string;
  sku: string;
  name: string;
  product_type: string;
  unit: string;
  stock: number;
  cost_price: string;
  is_active: boolean;
}

const productionDetailInclude = {
  recipe: {
    select: {
      id: true,
      code: true,
      name: true,
      version: true,
      isActive: true,
    },
  },
  product: {
    select: {
      id: true,
      sku: true,
      name: true,
      unit: true,
      stock: true,
      sellingPrice: true,
    },
  },
  creator: {
    select: { id: true, name: true, role: true },
  },
  ingredients: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  },
} satisfies BakeryPrisma.ProductionInclude;

type ProductionWithRelations = BakeryPrisma.ProductionGetPayload<{
  include: typeof productionDetailInclude;
}>;

export interface ProductionIngredientDTO {
  id: string;
  ingredientId: string;
  ingredientSku: string;
  ingredientName: string;
  unit: string;
  quantityPerBatch: number;
  totalQuantityUsed: number;
  unitCostSnapshot: number;
  costSource: "LATEST_PURCHASE" | "PRODUCT_COST_PRICE";
  totalCost: number;
  stockBefore: number;
  stockAfter: number;
}

export interface ProductionDTO {
  id: string;
  productionNumber: string;
  idempotencyKey: string | null;
  recipeId: string;
  recipeCode: string;
  recipeVersion: number;
  recipeNameSnapshot: string;
  productId: string;
  productSku: string;
  productName: string;
  productUnit: string;
  batchCount: number;
  yieldPerBatch: number;
  producedQuantity: number;
  addToFinishedStock: boolean;
  finishedStockBefore: number | null;
  finishedStockAfter: number | null;
  totalIngredientCost: number;
  unitProductionCost: number;
  producedAt: Date;
  notes: string | null;
  creator: {
    id: string;
    name: string;
    role: string;
  };
  ingredients: ProductionIngredientDTO[];
  ingredientsCount: number;
  createdAt: Date;
}

export interface ProductionPreviewIngredientDTO {
  ingredientId: string;
  ingredientSku: string;
  ingredientName: string;
  recipeUnit: string;
  productBaseUnit: string;
  unitMatched: boolean;
  isActive: boolean;
  isRawMaterial: boolean;
  quantityPerBatch: number;
  totalQuantityNeeded: number;
  availableStock: number;
  stockAfter: number;
  shortage: number;
  isStockSufficient: boolean;
  estimatedUnitCost: number;
  costSource: ProductionCostSource;
  estimatedLineCost: number;
}

export interface ProductionPreviewDTO {
  product: {
    id: string;
    sku: string;
    name: string;
    productType: "FINISHED_GOOD" | "RAW_MATERIAL";
    unit: string;
    stock: number;
    sellingPrice: number;
    isActive: boolean;
  };
  recipe: {
    id: string;
    code: string;
    name: string;
    version: number;
    yieldQuantity: number;
    isActive: boolean;
  } | null;
  batchCount: number;
  yieldPerBatch: number;
  producedQuantity: number;
  canProduce: boolean;
  blockers: string[];
  costCoverage: "COMPLETE" | "PARTIAL" | "UNAVAILABLE";
  missingCostItemsCount: number;
  estimatedTotalIngredientCost: number;
  estimatedUnitProductionCost: number;
  ingredients: ProductionPreviewIngredientDTO[];
}

function mapProduction(row: ProductionWithRelations): ProductionDTO {
  return {
    id: row.id,
    productionNumber: row.productionNumber,
    idempotencyKey: row.idempotencyKey,
    recipeId: row.recipeId,
    recipeCode: row.recipe.code,
    recipeVersion: row.recipeVersion,
    recipeNameSnapshot: row.recipeNameSnapshot,
    productId: row.productId,
    productSku: row.productSku,
    productName: row.productName,
    productUnit: row.productUnit,
    batchCount: row.batchCount,
    yieldPerBatch: row.yieldPerBatch,
    producedQuantity: row.producedQuantity,
    addToFinishedStock: row.addToFinishedStock,
    finishedStockBefore: row.finishedStockBefore,
    finishedStockAfter: row.finishedStockAfter,
    totalIngredientCost: roundMoney(Number(row.totalIngredientCost)),
    unitProductionCost: roundMoney(Number(row.unitProductionCost)),
    producedAt: row.producedAt,
    notes: row.notes,
    creator: row.creator,
    ingredients: row.ingredients.map((ing) => ({
      id: ing.id,
      ingredientId: ing.ingredientId,
      ingredientSku: ing.ingredientSku,
      ingredientName: ing.ingredientName,
      unit: ing.unit,
      quantityPerBatch: ing.quantityPerBatch,
      totalQuantityUsed: ing.totalQuantityUsed,
      unitCostSnapshot: roundMoney(Number(ing.unitCostSnapshot)),
      costSource: ing.costSource as "LATEST_PURCHASE" | "PRODUCT_COST_PRICE",
      totalCost: roundMoney(Number(ing.totalCost)),
      stockBefore: ing.stockBefore,
      stockAfter: ing.stockAfter,
    })),
    ingredientsCount: row.ingredients.length,
    createdAt: row.createdAt,
  };
}

async function loadLatestPurchaseCostMap(
  dbClient: {
    purchaseReceiptItem: ReturnType<typeof getBakeryPrisma>["purchaseReceiptItem"];
  },
  ingredientIds: string[],
): Promise<Map<string, number>> {
  const uniqueIds = Array.from(new Set(ingredientIds));
  const map = new Map<string, number>();
  if (uniqueIds.length === 0) return map;

  const rows = await dbClient.purchaseReceiptItem.findMany({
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

function buildDateFilter(
  startDate?: string,
  endDate?: string,
): BakeryPrisma.DateTimeFilter | undefined {
  if (!startDate && !endDate) return undefined;

  if (startDate && endDate && startDate > endDate) {
    throw ApiError.badRequest(
      "Tanggal mulai tidak boleh lebih besar dari tanggal akhir.",
    );
  }

  if (startDate && endDate) {
    return jakartaDateRangeToUtc(startDate, endDate);
  }

  return {
    ...(startDate ? { gte: new Date(`${startDate}T00:00:00.000+07:00`) } : {}),
    ...(endDate ? { lte: new Date(`${endDate}T23:59:59.999+07:00`) } : {}),
  };
}

export async function previewProduction(
  query: PreviewProductionQuery,
): Promise<ProductionPreviewDTO> {
  const db = requireBakeryPrisma("simulasi produksi");

  const product = await db.product.findUnique({
    where: { id: query.productId },
    select: {
      id: true,
      sku: true,
      name: true,
      productType: true,
      unit: true,
      stock: true,
      sellingPrice: true,
      isActive: true,
      recipe: {
        include: {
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
                  stock: true,
                  costPrice: true,
                  isActive: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!product) {
    throw ApiError.notFound("Produk jadi tidak ditemukan.");
  }

  if (product.productType !== "FINISHED_GOOD") {
    throw ApiError.badRequest(
      `Produk "${product.name}" bertipe Bahan Baku (RAW_MATERIAL) dan tidak dapat diproduksi sebagai produk jadi.`,
    );
  }

  const productSummary = {
    id: product.id,
    sku: product.sku,
    name: product.name,
    productType: product.productType,
    unit: product.unit,
    stock: product.stock,
    sellingPrice: roundMoney(Number(product.sellingPrice)),
    isActive: product.isActive,
  };

  if (!product.recipe) {
    return {
      product: productSummary,
      recipe: null,
      batchCount: query.batchCount ?? 1,
      yieldPerBatch: 0,
      producedQuantity: 0,
      canProduce: false,
      blockers: [
        `Produk "${product.name}" belum memiliki resep. Buat resep terlebih dahulu di menu Resep Produk.`,
      ],
      costCoverage: "UNAVAILABLE",
      missingCostItemsCount: 0,
      estimatedTotalIngredientCost: 0,
      estimatedUnitProductionCost: 0,
      ingredients: [],
    };
  }

  const recipe = product.recipe;
  const blockers: string[] = [];

  if (!recipe.isActive) {
    blockers.push(
      `Resep ${recipe.code} "${recipe.name}" sedang nonaktif. Aktifkan resep sebelum mencatat produksi.`,
    );
  }

  if (recipe.items.length === 0) {
    blockers.push(
      `Resep ${recipe.code} "${recipe.name}" tidak lengkap karena belum memiliki komposisi bahan baku.`,
    );
  }

  const { batchCount, producedQuantity } = resolveBatchAndOutput(
    recipe.yieldQuantity,
    query.batchCount,
    query.targetQuantity,
    product.unit,
  );

  const latestCostMap = await loadLatestPurchaseCostMap(
    db,
    recipe.items.map((it) => it.ingredientId),
  );

  const ingredients: ProductionPreviewIngredientDTO[] = recipe.items.map(
    (item) => {
      const ing = item.ingredient;
      const totalQuantityNeeded = item.quantity * batchCount;
      const availableStock = ing.stock;
      const stockAfter = availableStock - totalQuantityNeeded;
      const shortage = Math.max(0, totalQuantityNeeded - availableStock);
      const isStockSufficient = availableStock >= totalQuantityNeeded;
      const unitMatched =
        item.unit.trim().toLowerCase() === ing.unit.trim().toLowerCase();
      const isRawMaterial = ing.productType === "RAW_MATERIAL";

      const latestPurchase = latestCostMap.get(item.ingredientId);
      const masterCost = roundMoney(Number(ing.costPrice ?? 0));

      let estimatedUnitCost = 0;
      let costSource: ProductionCostSource = "UNAVAILABLE";
      if (latestPurchase !== undefined && latestPurchase > 0) {
        estimatedUnitCost = latestPurchase;
        costSource = "LATEST_PURCHASE";
      } else if (Number.isFinite(masterCost) && masterCost > 0) {
        estimatedUnitCost = masterCost;
        costSource = "PRODUCT_COST_PRICE";
      }

      const estimatedLineCost = roundMoney(
        totalQuantityNeeded * estimatedUnitCost,
      );

      if (!isRawMaterial) {
        blockers.push(
          `Komposisi "${ing.name}" bukan bertipe Bahan Baku (RAW_MATERIAL).`,
        );
      }
      if (!ing.isActive) {
        blockers.push(`Bahan baku "${ing.name}" sedang nonaktif.`);
      }
      if (!unitMatched) {
        blockers.push(
          `Satuan bahan baku "${ing.name}" pada resep ("${item.unit}") tidak cocok dengan satuan dasar ("${ing.unit}").`,
        );
      }
      if (!isStockSufficient) {
        blockers.push(
          `Stok bahan baku "${ing.name}" tidak mencukupi (butuh ${totalQuantityNeeded} ${ing.unit}, tersedia ${availableStock} ${ing.unit}, kurang ${shortage} ${ing.unit}).`,
        );
      }
      if (costSource === "UNAVAILABLE") {
        blockers.push(
          `Harga beli maupun harga modal bahan baku "${ing.name}" belum tersedia (> Rp 0).`,
        );
      }

      return {
        ingredientId: ing.id,
        ingredientSku: ing.sku,
        ingredientName: ing.name,
        recipeUnit: item.unit,
        productBaseUnit: ing.unit,
        unitMatched,
        isActive: ing.isActive,
        isRawMaterial,
        quantityPerBatch: item.quantity,
        totalQuantityNeeded,
        availableStock,
        stockAfter,
        shortage,
        isStockSufficient,
        estimatedUnitCost,
        costSource,
        estimatedLineCost,
      };
    },
  );

  const missingCostItemsCount = ingredients.filter(
    (it) => it.costSource === "UNAVAILABLE",
  ).length;
  const costCoverage: "COMPLETE" | "PARTIAL" | "UNAVAILABLE" =
    ingredients.length === 0 || missingCostItemsCount === ingredients.length
      ? "UNAVAILABLE"
      : missingCostItemsCount > 0
        ? "PARTIAL"
        : "COMPLETE";

  const estimatedTotalIngredientCost = roundMoney(
    ingredients.reduce((sum, it) => sum + it.estimatedLineCost, 0),
  );
  const estimatedUnitProductionCost =
    producedQuantity > 0
      ? roundMoney(estimatedTotalIngredientCost / producedQuantity)
      : 0;

  return {
    product: productSummary,
    recipe: {
      id: recipe.id,
      code: recipe.code,
      name: recipe.name,
      version: recipe.version,
      yieldQuantity: recipe.yieldQuantity,
      isActive: recipe.isActive,
    },
    batchCount,
    yieldPerBatch: recipe.yieldQuantity,
    producedQuantity,
    canProduce: blockers.length === 0,
    blockers,
    costCoverage,
    missingCostItemsCount,
    estimatedTotalIngredientCost,
    estimatedUnitProductionCost,
    ingredients,
  };
}

export async function listProductions(query: ListProductionsQuery) {
  const { q, productId, recipeId, startDate, endDate, page, pageSize } = query;
  const skip = (page - 1) * pageSize;

  const producedAt = buildDateFilter(startDate, endDate);

  if (!isBakeryDatabaseConfigured()) {
    return {
      productions: [] as ProductionDTO[],
      meta: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        summary: {
          totalProductions: 0,
          totalBatches: 0,
          totalUnitsProduced: 0,
          totalProductionCost: 0,
        },
        bakeryDatabaseReady: false,
      },
    };
  }

  const db = getBakeryPrisma();

  const where: BakeryPrisma.ProductionWhereInput = {
    ...(productId ? { productId } : {}),
    ...(recipeId ? { recipeId } : {}),
    ...(producedAt ? { producedAt } : {}),
    ...(q
      ? {
          OR: [
            { productionNumber: { contains: q, mode: "insensitive" } },
            { recipeNameSnapshot: { contains: q, mode: "insensitive" } },
            { productName: { contains: q, mode: "insensitive" } },
            { productSku: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, total, aggregates] = await Promise.all([
    db.production.findMany({
      where,
      include: productionDetailInclude,
      orderBy: [{ producedAt: "desc" }, { createdAt: "desc" }],
      skip,
      take: pageSize,
    }),
    db.production.count({ where }),
    db.production.aggregate({
      where,
      _sum: {
        batchCount: true,
        producedQuantity: true,
        totalIngredientCost: true,
      },
    }),
  ]);

  return {
    productions: rows.map(mapProduction),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      summary: {
        totalProductions: total,
        totalBatches: aggregates._sum.batchCount ?? 0,
        totalUnitsProduced: aggregates._sum.producedQuantity ?? 0,
        totalProductionCost: roundMoney(
          Number(aggregates._sum.totalIngredientCost ?? 0),
        ),
      },
      bakeryDatabaseReady: true,
    },
  };
}

export async function getProductionById(id: string): Promise<ProductionDTO> {
  const db = requireBakeryPrisma("detail produksi");

  const row = await db.production.findUnique({
    where: { id },
    include: productionDetailInclude,
  });

  if (!row) {
    throw ApiError.notFound("Transaksi produksi tidak ditemukan.");
  }

  return mapProduction(row);
}

export async function createProduction(
  input: CreateProductionInput,
  actorId: string,
): Promise<{ production: ProductionDTO; replayed: boolean }> {
  const db = requireBakeryPrisma("pencatatan produksi");
  const idempotencyKey = input.idempotencyKey ?? null;
  const producedAt = parseProducedAt(input.producedAt);
  const addToFinishedStock = input.addToFinishedStock ?? true;

  // Fast path idempotency replay sebelum membuka lock
  if (idempotencyKey) {
    const existing = await db.production.findUnique({
      where: { idempotencyKey },
      include: productionDetailInclude,
    });
    if (existing) {
      return { production: mapProduction(existing), replayed: true };
    }
  }

  try {
    const createdId = await db.$transaction(
      async (tx) => {
        // Re-check idempotency di dalam transaksi
        if (idempotencyKey) {
          const existingInTx = await tx.production.findUnique({
            where: { idempotencyKey },
            select: { id: true },
          });
          if (existingInTx) {
            return { id: existingInTx.id, replayed: true };
          }
        }

        // Ambil resep & komposisi terkini untuk produk jadi yang dipilih
        const productWithRecipe = await tx.product.findUnique({
          where: { id: input.productId },
          select: {
            id: true,
            name: true,
            productType: true,
            unit: true,
            recipe: {
              include: {
                items: {
                  orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                },
              },
            },
          },
        });

        if (!productWithRecipe) {
          throw ApiError.notFound("Produk jadi yang dipilih tidak ditemukan.");
        }

        if (productWithRecipe.productType !== "FINISHED_GOOD") {
          throw ApiError.badRequest(
            `Produk "${productWithRecipe.name}" bertipe Bahan Baku (RAW_MATERIAL) dan tidak dapat diproduksi.`,
          );
        }

        const recipe = productWithRecipe.recipe;
        if (!recipe) {
          throw ApiError.badRequest(
            `Produk "${productWithRecipe.name}" belum memiliki resep terdaftar.`,
          );
        }

        if (!recipe.isActive) {
          throw ApiError.badRequest(
            `Resep ${recipe.code} "${recipe.name}" sedang nonaktif sehingga tidak dapat digunakan untuk produksi.`,
          );
        }

        if (recipe.items.length === 0) {
          throw ApiError.badRequest(
            `Resep ${recipe.code} "${recipe.name}" tidak lengkap (belum memiliki komposisi bahan baku).`,
          );
        }

        const { batchCount, producedQuantity } = resolveBatchAndOutput(
          recipe.yieldQuantity,
          input.batchCount,
          input.targetQuantity,
          productWithRecipe.unit,
        );

        // Kunci seluruh baris products terlibat dengan urutan ID konsisten (ORDER BY id ASC FOR UPDATE)
        // untuk mencegah deadlock & race condition stok pada produksi paralel.
        const lockIds = Array.from(
          new Set([
            productWithRecipe.id,
            ...recipe.items.map((item) => item.ingredientId),
          ]),
        ).sort();

        const lockedRows = await tx.$queryRaw<LockedProductRow[]>`
          SELECT id, sku, name, product_type::text AS product_type, unit, stock, cost_price::text AS cost_price, is_active
          FROM products
          WHERE id = ANY(${lockIds}::text[])
          ORDER BY id ASC
          FOR UPDATE
        `;

        const lockedMap = new Map(lockedRows.map((row) => [row.id, row]));
        const lockedFinished = lockedMap.get(productWithRecipe.id);
        if (!lockedFinished) {
          throw ApiError.notFound("Produk jadi tidak ditemukan saat penguncian stok.");
        }

        const latestCostMap = await loadLatestPurchaseCostMap(
          tx,
          recipe.items.map((item) => item.ingredientId),
        );

        // Validasi menyeluruh seluruh bahan baku di dalam lock sebelum ada mutasi stok satu pun
        const preparedIngredients: Array<{
          ingredientId: string;
          ingredientSku: string;
          ingredientName: string;
          unit: string;
          quantityPerBatch: number;
          totalQuantityUsed: number;
          unitCostSnapshot: number;
          costSource: "LATEST_PURCHASE" | "PRODUCT_COST_PRICE";
          totalCost: number;
          stockBefore: number;
          stockAfter: number;
        }> = [];

        for (const item of recipe.items) {
          const lockedIng = lockedMap.get(item.ingredientId);
          if (!lockedIng) {
            throw ApiError.notFound(
              `Bahan baku (ID: ${item.ingredientId}) pada resep tidak ditemukan.`,
            );
          }

          if (lockedIng.product_type !== "RAW_MATERIAL") {
            throw ApiError.badRequest(
              `Komposisi "${lockedIng.name}" bukan bertipe Bahan Baku (RAW_MATERIAL).`,
            );
          }

          if (!lockedIng.is_active) {
            throw ApiError.badRequest(
              `Bahan baku "${lockedIng.name}" sedang nonaktif dan tidak dapat digunakan untuk produksi.`,
            );
          }

          const baseUnit = lockedIng.unit.trim();
          if (item.unit.trim().toLowerCase() !== baseUnit.toLowerCase()) {
            throw ApiError.badRequest(
              `Satuan bahan baku "${lockedIng.name}" pada resep ("${item.unit}") tidak cocok dengan satuan dasar ("${baseUnit}").`,
            );
          }

          const totalQuantityUsed = item.quantity * batchCount;
          if (totalQuantityUsed <= 0) {
            throw ApiError.badRequest(
              `Kebutuhan bahan baku "${lockedIng.name}" harus lebih dari 0.`,
            );
          }

          const stockBefore = lockedIng.stock;
          if (stockBefore < totalQuantityUsed) {
            const shortage = totalQuantityUsed - stockBefore;
            throw ApiError.badRequest(
              `Stok bahan baku "${lockedIng.name}" tidak mencukupi (butuh ${totalQuantityUsed} ${baseUnit}, tersedia ${stockBefore} ${baseUnit}, kurang ${shortage} ${baseUnit}).`,
            );
          }

          const latestPurchase = latestCostMap.get(item.ingredientId);
          const masterCost = roundMoney(Number(lockedIng.cost_price ?? 0));

          let unitCostSnapshot: number;
          let costSource: "LATEST_PURCHASE" | "PRODUCT_COST_PRICE";

          if (latestPurchase !== undefined && latestPurchase > 0) {
            unitCostSnapshot = latestPurchase;
            costSource = "LATEST_PURCHASE";
          } else if (Number.isFinite(masterCost) && masterCost > 0) {
            unitCostSnapshot = masterCost;
            costSource = "PRODUCT_COST_PRICE";
          } else {
            throw ApiError.badRequest(
              `Harga beli maupun harga modal bahan baku "${lockedIng.name}" belum tersedia (> Rp 0). Isi modal produk atau terima pembelian bahan baku terlebih dahulu sebelum mencatat produksi.`,
            );
          }

          const totalCost = roundMoney(totalQuantityUsed * unitCostSnapshot);
          const stockAfter = stockBefore - totalQuantityUsed;

          preparedIngredients.push({
            ingredientId: lockedIng.id,
            ingredientSku: lockedIng.sku,
            ingredientName: lockedIng.name,
            unit: baseUnit,
            quantityPerBatch: item.quantity,
            totalQuantityUsed,
            unitCostSnapshot,
            costSource,
            totalCost,
            stockBefore,
            stockAfter,
          });
        }

        const totalIngredientCost = roundMoney(
          preparedIngredients.reduce((sum, ing) => sum + ing.totalCost, 0),
        );
        const unitProductionCost = roundMoney(
          totalIngredientCost / producedQuantity,
        );

        const finishedStockBefore = addToFinishedStock
          ? lockedFinished.stock
          : null;
        const finishedStockAfter =
          addToFinishedStock && finishedStockBefore !== null
            ? finishedStockBefore + producedQuantity
            : null;

        const productionNumber = generateProductionNumber();

        const production = await tx.production.create({
          data: {
            productionNumber,
            idempotencyKey,
            recipeId: recipe.id,
            recipeVersion: recipe.version,
            recipeNameSnapshot: recipe.name,
            productId: lockedFinished.id,
            productSku: lockedFinished.sku,
            productName: lockedFinished.name,
            productUnit: lockedFinished.unit,
            batchCount,
            yieldPerBatch: recipe.yieldQuantity,
            producedQuantity,
            addToFinishedStock,
            finishedStockBefore,
            finishedStockAfter,
            totalIngredientCost,
            unitProductionCost,
            producedAt,
            notes: input.notes ?? null,
            createdBy: actorId,
          },
          select: { id: true, productionNumber: true },
        });

        await tx.productionIngredient.createMany({
          data: preparedIngredients.map((ing) => ({
            productionId: production.id,
            ingredientId: ing.ingredientId,
            ingredientSku: ing.ingredientSku,
            ingredientName: ing.ingredientName,
            unit: ing.unit,
            quantityPerBatch: ing.quantityPerBatch,
            totalQuantityUsed: ing.totalQuantityUsed,
            unitCostSnapshot: ing.unitCostSnapshot,
            costSource: ing.costSource,
            totalCost: ing.totalCost,
            stockBefore: ing.stockBefore,
            stockAfter: ing.stockAfter,
          })),
        });

        // Kurangi stok setiap bahan baku & catat StockMovement OUT
        for (const ing of preparedIngredients) {
          await tx.product.update({
            where: { id: ing.ingredientId },
            data: { stock: ing.stockAfter },
          });

          await tx.stockMovement.create({
            data: {
              productId: ing.ingredientId,
              type: "OUT",
              quantity: ing.totalQuantityUsed,
              stockBefore: ing.stockBefore,
              stockAfter: ing.stockAfter,
              unitCost: ing.unitCostSnapshot,
              referenceType: "PRODUCTION",
              referenceId: production.id,
              notes: `Pemakaian produksi ${production.productionNumber} (${batchCount} batch ${lockedFinished.name})`,
              createdBy: actorId,
            },
          });
        }

        // Tambah stok produk jadi bila addToFinishedStock = true & catat StockMovement IN
        if (
          addToFinishedStock &&
          finishedStockBefore !== null &&
          finishedStockAfter !== null
        ) {
          await tx.product.update({
            where: { id: lockedFinished.id },
            data: { stock: finishedStockAfter },
          });

          await tx.stockMovement.create({
            data: {
              productId: lockedFinished.id,
              type: "IN",
              quantity: producedQuantity,
              stockBefore: finishedStockBefore,
              stockAfter: finishedStockAfter,
              unitCost: unitProductionCost,
              referenceType: "PRODUCTION",
              referenceId: production.id,
              notes: `Hasil produksi ${production.productionNumber} (${batchCount} batch × ${recipe.yieldQuantity} ${lockedFinished.unit})`,
              createdBy: actorId,
            },
          });
        }

        await tx.activityLog.create({
          data: {
            userId: actorId,
            action: "CREATE_PRODUCTION",
            entity: "production",
            entityId: production.id,
            description: `Mencatat produksi ${production.productionNumber} untuk "${lockedFinished.name}" (${batchCount} batch = ${producedQuantity} ${lockedFinished.unit}, total biaya bahan Rp ${totalIngredientCost.toLocaleString("id-ID")}, tambah stok jadi: ${addToFinishedStock ? "Ya" : "Tidak"})`,
          },
        });

        return { id: production.id, replayed: false };
      },
      TX_OPTIONS,
    );

    const full = await db.production.findUniqueOrThrow({
      where: { id: createdId.id },
      include: productionDetailInclude,
    });

    return { production: mapProduction(full), replayed: createdId.replayed };
  } catch (error) {
    // Tangani race condition unik pada idempotency_key secara bersih (replay)
    if (
      idempotencyKey &&
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      const existing = await db.production.findUnique({
        where: { idempotencyKey },
        include: productionDetailInclude,
      });
      if (existing) {
        return { production: mapProduction(existing), replayed: true };
      }
    }
    throw error;
  }
}
