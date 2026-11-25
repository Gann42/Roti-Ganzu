export type ProductionCostSource =
  | "LATEST_PURCHASE"
  | "PRODUCT_COST_PRICE"
  | "UNAVAILABLE";

export interface ProductionIngredientRecord {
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

export interface ProductionRecord {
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
  producedAt: string;
  notes: string | null;
  creator: {
    id: string;
    name: string;
    role: string;
  };
  ingredients: ProductionIngredientRecord[];
  ingredientsCount: number;
  createdAt: string;
}

export interface ProductionPreviewIngredient {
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

export interface ProductionPreview {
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
  ingredients: ProductionPreviewIngredient[];
}

export interface ProductionSummary {
  totalProductions: number;
  totalBatches: number;
  totalUnitsProduced: number;
  totalProductionCost: number;
}

export interface ProductionListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: ProductionSummary;
  bakeryDatabaseReady?: boolean;
}

export interface ProductionListParams {
  q?: string;
  productId?: string;
  recipeId?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface CreateProductionPayload {
  productId: string;
  batchCount?: number;
  targetQuantity?: number;
  addToFinishedStock?: boolean;
  idempotencyKey?: string;
  producedAt?: string | null;
  notes?: string | null;
}
