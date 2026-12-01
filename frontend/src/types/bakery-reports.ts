import type { DiscountType, PaymentMethod } from "./sale";

export type ReportPreset =
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "this_month"
  | "custom";

export type ReportExportType = "summary" | "transactions" | "products";

export type GrossProfitStatus = "ACCURATE" | "PARTIAL" | "UNAVAILABLE" | "EMPTY";

export interface GrossProfitReport {
  status: GrossProfitStatus;
  netSales: number;
  coveredNetSales: number;
  totalCogs: number | null;
  grossProfit: number | null;
  grossMarginPercent: number | null;
  totalItemsCount: number;
  completeSnapshotItemsCount: number;
  missingSnapshotItemsCount: number;
  missingSnapshotSalesCount: number;
  methodology: string;
  warning: string | null;
}

export interface DailySalesPoint {
  date: string;
  transactions: number;
  itemsSold?: number;
  grossSales?: number;
  itemDiscount?: number;
  globalDiscount?: number;
  discount?: number;
  netSales?: number;
  totalTax?: number;
  totalRevenue: number;
  totalCogs?: number | null;
  grossProfit?: number | null;
  hasMissingSnapshot?: boolean;
}

export interface ReportPaymentBreakdown {
  method: PaymentMethod;
  label: string;
  count: number;
  totalAmount: number;
  sharePercent: number;
}

export interface ReportTopProduct {
  productId: string;
  productSku: string;
  productName: string;
  categoryName: string;
  unit: string;
  quantitySold: number;
  grossSales: number;
  itemDiscount?: number;
  allocatedGlobalDiscount?: number;
  allocatedDiscount: number;
  netSales: number;
  totalCogs: number | null;
  grossProfit: number | null;
  marginPercent: number | null;
  hasMissingSnapshot: boolean;
}

export interface ReportTransactionRow {
  id: string;
  invoiceNumber: string;
  soldAt: string;
  jakartaDate: string;
  cashierName: string;
  customerName: string | null;
  paymentMethod: PaymentMethod;
  itemCount: number;
  totalQuantity: number;
  subtotal: number;
  itemDiscountTotal: number;
  subtotalAfterItemDiscount: number;
  globalDiscountType: DiscountType;
  globalDiscountValue: number;
  globalDiscountAmount: number;
  discount: number;
  netSales: number;
  taxEnabled: boolean;
  taxRate: number;
  tax: number;
  totalAmount: number;
  totalCogs: number | null;
  grossProfit: number | null;
  hasCompleteCostSnapshot: boolean;
}

export interface BakerySalesReportData {
  timezone: string;
  scope: "STORE" | "CASHIER";
  period: {
    preset: ReportPreset;
    startDate: string;
    endDate: string;
  };
  quickPeriods: {
    today: { transactions: number; netSales: number; totalRevenue: number };
    weekly: { transactions: number; netSales: number; totalRevenue: number };
    monthly: { transactions: number; netSales: number; totalRevenue: number };
  };
  summary: {
    totalTransactions: number;
    totalItemsSold: number;
    grossSales: number;
    totalItemDiscount: number;
    totalGlobalDiscount: number;
    totalDiscount: number;
    netSales: number;
    totalTax: number;
    totalRevenue: number;
    averageOrderValue: number;
  };
  grossProfit: GrossProfitReport | null;
  dailySeries: DailySalesPoint[];
  paymentMethods: ReportPaymentBreakdown[];
  topProducts: ReportTopProduct[];
  transactions: ReportTransactionRow[];
  bakeryDatabaseReady?: boolean;
}

export interface BakerySalesReportParams {
  preset: ReportPreset;
  startDate?: string;
  endDate?: string;
  paymentMethod?: PaymentMethod | "";
}

export interface ProductCostComparisonRow {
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

export interface BatchHppHistoryRow {
  productionId: string;
  productionNumber: string;
  producedAt: string;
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

export interface IngredientPriceChangeRow {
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

export interface IncompleteRecipeCostWarning {
  recipeId: string;
  recipeCode: string;
  recipeName: string;
  productId: string;
  productName: string;
  costCoverage: "PARTIAL" | "UNAVAILABLE";
  missingIngredients: string[];
}

export interface ProductionCostingReportData {
  timezone: string;
  period: {
    preset: ReportPreset;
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
  productComparisons: ProductCostComparisonRow[];
  batchHistory: BatchHppHistoryRow[];
  ingredientPriceChanges: IngredientPriceChangeRow[];
  incompleteRecipes: IncompleteRecipeCostWarning[];
  bakeryDatabaseReady: boolean;
}
