export type CostSourceType =
  | "LATEST_PURCHASE"
  | "PRODUCT_COST_PRICE"
  | "UNAVAILABLE";

export type RecipeCostCoverage = "COMPLETE" | "PARTIAL" | "UNAVAILABLE";

export interface RecipeItemDetail {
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

export interface RecipeRecord {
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
  items: RecipeItemDetail[];
  itemsCount: number;
  productionsCount: number;
  estimatedBatchCost: number;
  estimatedUnitHpp: number;
  estimatedMarginPerUnit: number;
  estimatedMarginPercent: number;
  costCoverage?: RecipeCostCoverage;
  missingCostItemsCount?: number;
  maxProducibleBatches: number;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeSummary {
  totalRecipes: number;
  activeRecipes: number;
  inactiveRecipes: number;
  finishedGoodsWithoutRecipe: number;
}

export interface RecipeListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: RecipeSummary;
  bakeryDatabaseReady?: boolean;
}

export interface RecipeListParams {
  q?: string;
  productId?: string;
  isActive?: "" | "true" | "false";
  page?: number;
  pageSize?: number;
}

export interface RecipeItemPayload {
  ingredientId: string;
  quantity: number;
  unit?: string | null;
  notes?: string | null;
}

export interface CreateRecipePayload {
  productId: string;
  name: string;
  yieldQuantity: number;
  notes?: string | null;
  isActive?: boolean;
  items: RecipeItemPayload[];
}

export interface UpdateRecipePayload {
  name: string;
  yieldQuantity: number;
  notes?: string | null;
  isActive?: boolean;
  items: RecipeItemPayload[];
}
