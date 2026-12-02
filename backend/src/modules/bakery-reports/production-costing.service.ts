import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
} from "../../lib/bakery-prisma.js";
import {
  ASIA_JAKARTA_TIMEZONE,
  jakartaDateRangeToUtc,
  resolveJakartaReportRange,
} from "../../utils/jakarta-time.js";
import type { BakeryProductionCostingQuery } from "./bakery-reports.schema.js";

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface ProductCostComparisonDTO {
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  sellingPrice: number;
  productionsCount: number;
  totalBatches: number;
  totalUnitsProduced: number;
  totalActualCost: number;
  actualAvgUnitHpp: number;
  latestActualUnitHpp: number;
  earliestActualUnitHpp: number;
  unitHppTrendDelta: number | null;
  recipeCode: string | null;
  recipeVersion: number | null;
  recipeCostCoverage: "COMPLETE" | "PARTIAL" | "UNAVAILABLE" | "NO_RECIPE";
  estimatedRecipeUnitHpp: number | null;
  variancePerUnit: number | null;
  variancePercent: number | null;
  actualMarginPerUnit: number;
  actualMarginPercent: number | null;
  costSharePercent: number;
}

export interface BatchHppHistoryRowDTO {
  productionId: string;
  productionNumber: string;
  producedAt: Date;
  productId: string;
  productSku: string;
  productName: string;
  productUnit: string;
  recipeCode: string;
  recipeVersion: number;
  recipeNameSnapshot: string;
  batchCount: number;
  yieldPerBatch: number;
  producedQuantity: number;
  actualTotalCost: number;
  actualUnitHpp: number;
  previousBatchUnitHpp: number | null;
  deltaFromPreviousBatch: number | null;
  deltaPercent: number | null;
  ingredientsCount: number;
}

export interface IngredientPriceChangeRowDTO {
  ingredientId: string;
  ingredientSku: string;
  ingredientName: string;
  unit: string;
  usagesCount: number;
  totalQuantityUsed: number;
  totalSpent: number;
  firstUnitCost: number;
  latestUnitCost: number;
  minUnitCost: number;
  maxUnitCost: number;
  deltaAmount: number;
  deltaPercent: number | null;
  latestCostSource: "LATEST_PURCHASE" | "PRODUCT_COST_PRICE";
  hasPriceChanged: boolean;
}

export interface IncompleteRecipeCostWarningDTO {
  recipeId: string;
  recipeCode: string;
  recipeName: string;
  productId: string;
  productName: string;
  costCoverage: "PARTIAL" | "UNAVAILABLE";
  missingIngredients: string[];
}

export interface ProductionCostingReportDTO {
  timezone: string;
  period: {
    preset: BakeryProductionCostingQuery["preset"];
    startDate: string;
    endDate: string;
  };
  summary: {
    totalProductions: number;
    totalBatches: number;
    totalUnitsProduced: number;
    totalProductionCost: number;
    weightedAvgUnitHpp: number | null;
    productsProducedCount: number;
    ingredientsWithPriceChangesCount: number;
    recipesWithIncompleteCostCount: number;
    highestCostProduct: {
      productId: string;
      productName: string;
      totalActualCost: number;
      actualAvgUnitHpp: number;
    } | null;
  };
  productComparisons: ProductCostComparisonDTO[];
  batchHistory: BatchHppHistoryRowDTO[];
  ingredientPriceChanges: IngredientPriceChangeRowDTO[];
  incompleteRecipes: IncompleteRecipeCostWarningDTO[];
  bakeryDatabaseReady: boolean;
}

/**
 * Laporan analisis biaya produksi & HPP aktual (Stage 8.5) — 100% READ-ONLY.
 * Seluruh biaya aktual dihitung langsung dari snapshot immutable ProductionIngredient
 * dan dibandingkan terhadap estimasi resep aktif tanpa mengarang harga bahan yang kosong.
 */
export async function getProductionCostingReport(
  query: BakeryProductionCostingQuery,
): Promise<ProductionCostingReportDTO> {
  const range = resolveJakartaReportRange(
    query.preset,
    query.startDate,
    query.endDate,
  );

  if (!isBakeryDatabaseConfigured()) {
    return {
      timezone: ASIA_JAKARTA_TIMEZONE,
      period: {
        preset: query.preset,
        startDate: range.startDate,
        endDate: range.endDate,
      },
      summary: {
        totalProductions: 0,
        totalBatches: 0,
        totalUnitsProduced: 0,
        totalProductionCost: 0,
        weightedAvgUnitHpp: null,
        productsProducedCount: 0,
        ingredientsWithPriceChangesCount: 0,
        recipesWithIncompleteCostCount: 0,
        highestCostProduct: null,
      },
      productComparisons: [],
      batchHistory: [],
      ingredientPriceChanges: [],
      incompleteRecipes: [],
      bakeryDatabaseReady: false,
    };
  }

  const db = getBakeryPrisma();
  const producedAtRange = jakartaDateRangeToUtc(range.startDate, range.endDate);

  const [productions, activeRecipes] = await Promise.all([
    db.production.findMany({
      where: {
        producedAt: producedAtRange,
        ...(query.productId ? { productId: query.productId } : {}),
      },
      include: {
        recipe: {
          select: {
            id: true,
            code: true,
            version: true,
          },
        },
        product: {
          select: {
            id: true,
            sku: true,
            name: true,
            unit: true,
            sellingPrice: true,
          },
        },
        ingredients: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        },
      },
      orderBy: [{ producedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    }),
    db.recipe.findMany({
      where: {
        isActive: true,
        ...(query.productId ? { productId: query.productId } : {}),
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
          },
        },
        items: {
          include: {
            ingredient: {
              select: {
                id: true,
                name: true,
                costPrice: true,
              },
            },
          },
        },
      },
    }),
  ]);

  // Ambil harga beli terakhir untuk seluruh bahan di resep aktif (1 batch query, tanpa N+1)
  const recipeIngredientIds = Array.from(
    new Set(
      activeRecipes.flatMap((r) => r.items.map((item) => item.ingredientId)),
    ),
  );
  const latestPurchaseMap = new Map<string, number>();
  if (recipeIngredientIds.length > 0) {
    const purchaseRows = await db.purchaseReceiptItem.findMany({
      where: {
        productId: { in: recipeIngredientIds },
        unitCost: { gt: 0 },
      },
      distinct: ["productId"],
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        productId: true,
        unitCost: true,
      },
    });
    for (const row of purchaseRows) {
      const val = roundMoney(Number(row.unitCost));
      if (Number.isFinite(val) && val > 0) {
        latestPurchaseMap.set(row.productId, val);
      }
    }
  }

  // Hitung estimasi HPP resep aktif & kumpulkan resep dengan biaya bahan yang belum lengkap
  const recipeEstimateByProduct = new Map<
    string,
    {
      recipeCode: string;
      recipeVersion: number;
      costCoverage: "COMPLETE" | "PARTIAL" | "UNAVAILABLE";
      estimatedUnitHpp: number | null;
    }
  >();
  const incompleteRecipes: IncompleteRecipeCostWarningDTO[] = [];

  for (const recipe of activeRecipes) {
    const missingNames: string[] = [];
    let batchCost = 0;

    for (const item of recipe.items) {
      const latestPurchase = latestPurchaseMap.get(item.ingredientId);
      const masterCost = roundMoney(Number(item.ingredient.costPrice ?? 0));
      let unitCost = 0;
      if (latestPurchase !== undefined && latestPurchase > 0) {
        unitCost = latestPurchase;
      } else if (Number.isFinite(masterCost) && masterCost > 0) {
        unitCost = masterCost;
      } else {
        missingNames.push(item.ingredient.name);
      }
      batchCost = roundMoney(batchCost + item.quantity * unitCost);
    }

    const costCoverage: "COMPLETE" | "PARTIAL" | "UNAVAILABLE" =
      recipe.items.length === 0 || missingNames.length === recipe.items.length
        ? "UNAVAILABLE"
        : missingNames.length > 0
          ? "PARTIAL"
          : "COMPLETE";

    // Jangan pernah mengarang estimasi HPP bila ada bahan baku tanpa harga!
    const estimatedUnitHpp =
      costCoverage === "COMPLETE" && recipe.yieldQuantity > 0
        ? roundMoney(batchCost / recipe.yieldQuantity)
        : null;

    recipeEstimateByProduct.set(recipe.productId, {
      recipeCode: recipe.code,
      recipeVersion: recipe.version,
      costCoverage,
      estimatedUnitHpp,
    });

    if (costCoverage !== "COMPLETE") {
      incompleteRecipes.push({
        recipeId: recipe.id,
        recipeCode: recipe.code,
        recipeName: recipe.name,
        productId: recipe.productId,
        productName: recipe.product.name,
        costCoverage,
        missingIngredients: missingNames,
      });
    }
  }

  // 1. Bangun riwayat HPP per batch (kronologis untuk menghitung delta antarbatch)
  const lastUnitHppByProduct = new Map<string, number>();
  const batchHistoryAsc: BatchHppHistoryRowDTO[] = [];

  // 2. Agregasi per produk jadi & per bahan baku dari ProductionIngredient snapshot
  const productAggMap = new Map<
    string,
    {
      productId: string;
      productSku: string;
      productName: string;
      unit: string;
      sellingPrice: number;
      productionsCount: number;
      totalBatches: number;
      totalUnitsProduced: number;
      totalActualCost: number;
      earliestActualUnitHpp: number;
      latestActualUnitHpp: number;
    }
  >();

  const ingredientAggMap = new Map<
    string,
    {
      ingredientId: string;
      ingredientSku: string;
      ingredientName: string;
      unit: string;
      usagesCount: number;
      totalQuantityUsed: number;
      totalSpent: number;
      firstUnitCost: number;
      latestUnitCost: number;
      minUnitCost: number;
      maxUnitCost: number;
      latestCostSource: "LATEST_PURCHASE" | "PRODUCT_COST_PRICE";
    }
  >();

  let grandTotalCost = 0;
  let grandTotalBatches = 0;
  let grandTotalUnits = 0;

  for (const prod of productions) {
    // Hitung ulang total aktual langsung dari snapshot ProductionIngredient agar 100% terverifikasi
    const snapshotTotalCost = roundMoney(
      prod.ingredients.reduce((sum, ing) => sum + Number(ing.totalCost), 0),
    );
    const actualUnitHpp =
      prod.producedQuantity > 0
        ? roundMoney(snapshotTotalCost / prod.producedQuantity)
        : 0;

    grandTotalCost = roundMoney(grandTotalCost + snapshotTotalCost);
    grandTotalBatches += prod.batchCount;
    grandTotalUnits += prod.producedQuantity;

    const prevUnitHpp = lastUnitHppByProduct.get(prod.productId) ?? null;
    const deltaFromPreviousBatch =
      prevUnitHpp !== null ? roundMoney(actualUnitHpp - prevUnitHpp) : null;
    const deltaPercent =
      prevUnitHpp !== null && prevUnitHpp > 0 && deltaFromPreviousBatch !== null
        ? roundMoney((deltaFromPreviousBatch / prevUnitHpp) * 100)
        : null;
    lastUnitHppByProduct.set(prod.productId, actualUnitHpp);

    batchHistoryAsc.push({
      productionId: prod.id,
      productionNumber: prod.productionNumber,
      producedAt: prod.producedAt,
      productId: prod.productId,
      productSku: prod.productSku,
      productName: prod.productName,
      productUnit: prod.productUnit,
      recipeCode: prod.recipe.code,
      recipeVersion: prod.recipeVersion,
      recipeNameSnapshot: prod.recipeNameSnapshot,
      batchCount: prod.batchCount,
      yieldPerBatch: prod.yieldPerBatch,
      producedQuantity: prod.producedQuantity,
      actualTotalCost: snapshotTotalCost,
      actualUnitHpp,
      previousBatchUnitHpp: prevUnitHpp,
      deltaFromPreviousBatch,
      deltaPercent,
      ingredientsCount: prod.ingredients.length,
    });

    const existingProd = productAggMap.get(prod.productId);
    if (!existingProd) {
      productAggMap.set(prod.productId, {
        productId: prod.productId,
        productSku: prod.product.sku,
        productName: prod.product.name,
        unit: prod.product.unit,
        sellingPrice: roundMoney(Number(prod.product.sellingPrice)),
        productionsCount: 1,
        totalBatches: prod.batchCount,
        totalUnitsProduced: prod.producedQuantity,
        totalActualCost: snapshotTotalCost,
        earliestActualUnitHpp: actualUnitHpp,
        latestActualUnitHpp: actualUnitHpp,
      });
    } else {
      existingProd.productionsCount += 1;
      existingProd.totalBatches += prod.batchCount;
      existingProd.totalUnitsProduced += prod.producedQuantity;
      existingProd.totalActualCost = roundMoney(
        existingProd.totalActualCost + snapshotTotalCost,
      );
      existingProd.latestActualUnitHpp = actualUnitHpp;
    }

    for (const ing of prod.ingredients) {
      const unitCost = roundMoney(Number(ing.unitCostSnapshot));
      const lineCost = roundMoney(Number(ing.totalCost));
      const costSource = ing.costSource as
        | "LATEST_PURCHASE"
        | "PRODUCT_COST_PRICE";

      const existingIng = ingredientAggMap.get(ing.ingredientId);
      if (!existingIng) {
        ingredientAggMap.set(ing.ingredientId, {
          ingredientId: ing.ingredientId,
          ingredientSku: ing.ingredientSku,
          ingredientName: ing.ingredientName,
          unit: ing.unit,
          usagesCount: 1,
          totalQuantityUsed: ing.totalQuantityUsed,
          totalSpent: lineCost,
          firstUnitCost: unitCost,
          latestUnitCost: unitCost,
          minUnitCost: unitCost,
          maxUnitCost: unitCost,
          latestCostSource: costSource,
        });
      } else {
        existingIng.usagesCount += 1;
        existingIng.totalQuantityUsed += ing.totalQuantityUsed;
        existingIng.totalSpent = roundMoney(existingIng.totalSpent + lineCost);
        existingIng.latestUnitCost = unitCost;
        existingIng.minUnitCost = Math.min(existingIng.minUnitCost, unitCost);
        existingIng.maxUnitCost = Math.max(existingIng.maxUnitCost, unitCost);
        existingIng.latestCostSource = costSource;
      }
    }
  }

  const productComparisons: ProductCostComparisonDTO[] = Array.from(
    productAggMap.values(),
  )
    .map((agg) => {
      const actualAvgUnitHpp =
        agg.totalUnitsProduced > 0
          ? roundMoney(agg.totalActualCost / agg.totalUnitsProduced)
          : 0;
      const recEst = recipeEstimateByProduct.get(agg.productId);
      const estimatedRecipeUnitHpp = recEst?.estimatedUnitHpp ?? null;
      const variancePerUnit =
        estimatedRecipeUnitHpp !== null
          ? roundMoney(actualAvgUnitHpp - estimatedRecipeUnitHpp)
          : null;
      const variancePercent =
        estimatedRecipeUnitHpp !== null &&
        estimatedRecipeUnitHpp > 0 &&
        variancePerUnit !== null
          ? roundMoney((variancePerUnit / estimatedRecipeUnitHpp) * 100)
          : null;
      const actualMarginPerUnit = roundMoney(
        agg.sellingPrice - agg.latestActualUnitHpp,
      );
      const actualMarginPercent =
        agg.sellingPrice > 0
          ? roundMoney((actualMarginPerUnit / agg.sellingPrice) * 100)
          : null;
      const costSharePercent =
        grandTotalCost > 0
          ? roundMoney((agg.totalActualCost / grandTotalCost) * 100)
          : 0;

      return {
        productId: agg.productId,
        productSku: agg.productSku,
        productName: agg.productName,
        unit: agg.unit,
        sellingPrice: agg.sellingPrice,
        productionsCount: agg.productionsCount,
        totalBatches: agg.totalBatches,
        totalUnitsProduced: agg.totalUnitsProduced,
        totalActualCost: agg.totalActualCost,
        actualAvgUnitHpp,
        latestActualUnitHpp: agg.latestActualUnitHpp,
        earliestActualUnitHpp: agg.earliestActualUnitHpp,
        unitHppTrendDelta:
          agg.productionsCount >= 2
            ? roundMoney(agg.latestActualUnitHpp - agg.earliestActualUnitHpp)
            : null,
        recipeCode: recEst?.recipeCode ?? null,
        recipeVersion: recEst?.recipeVersion ?? null,
        recipeCostCoverage: recEst?.costCoverage ?? ("NO_RECIPE" as const),
        estimatedRecipeUnitHpp,
        variancePerUnit,
        variancePercent,
        actualMarginPerUnit,
        actualMarginPercent,
        costSharePercent,
      };
    })
    .sort((a, b) => b.totalActualCost - a.totalActualCost);

  const ingredientPriceChanges: IngredientPriceChangeRowDTO[] = Array.from(
    ingredientAggMap.values(),
  )
    .map((ing) => {
      const deltaAmount = roundMoney(ing.latestUnitCost - ing.firstUnitCost);
      const deltaPercent =
        ing.firstUnitCost > 0
          ? roundMoney((deltaAmount / ing.firstUnitCost) * 100)
          : null;
      const hasPriceChanged =
        Math.abs(deltaAmount) > 0.001 ||
        Math.abs(ing.maxUnitCost - ing.minUnitCost) > 0.001;

      return {
        ...ing,
        deltaAmount,
        deltaPercent,
        hasPriceChanged,
      };
    })
    .sort((a, b) => {
      if (a.hasPriceChanged !== b.hasPriceChanged) {
        return a.hasPriceChanged ? -1 : 1;
      }
      return b.totalSpent - a.totalSpent;
    });

  const highest = productComparisons[0] ?? null;

  return {
    timezone: ASIA_JAKARTA_TIMEZONE,
    period: {
      preset: query.preset,
      startDate: range.startDate,
      endDate: range.endDate,
    },
    summary: {
      totalProductions: productions.length,
      totalBatches: grandTotalBatches,
      totalUnitsProduced: grandTotalUnits,
      totalProductionCost: grandTotalCost,
      weightedAvgUnitHpp:
        grandTotalUnits > 0
          ? roundMoney(grandTotalCost / grandTotalUnits)
          : null,
      productsProducedCount: productComparisons.length,
      ingredientsWithPriceChangesCount: ingredientPriceChanges.filter(
        (i) => i.hasPriceChanged,
      ).length,
      recipesWithIncompleteCostCount: incompleteRecipes.length,
      highestCostProduct: highest
        ? {
            productId: highest.productId,
            productName: highest.productName,
            totalActualCost: highest.totalActualCost,
            actualAvgUnitHpp: highest.actualAvgUnitHpp,
          }
        : null,
    },
    productComparisons,
    // Batasi riwayat batch JSON agar payload response tetap aman di bawah batas 4,5 MB Vercel Functions.
    batchHistory: [...batchHistoryAsc].reverse().slice(0, 200),
    ingredientPriceChanges,
    incompleteRecipes,
    bakeryDatabaseReady: true,
  };
}
