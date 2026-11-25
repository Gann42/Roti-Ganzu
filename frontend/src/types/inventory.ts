export type StockMovementType =
  | "IN"
  | "OUT"
  | "ADJUSTMENT"
  | "WASTE"
  | "VOID_RETURN";

export type ManualStockAction = "IN" | "OUT" | "ADJUSTMENT" | "WASTE";

export type InventoryStockFilter = "all" | "healthy" | "low" | "out";

export interface InventoryProductItem {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  unit: string;
  stock: number;
  minStock: number;
  stockState: "OUT" | "LOW" | "HEALTHY";
  isActive: boolean;
  imageUrl: string | null;
  sellingPrice: number;
  costPrice: number | null;
  category: {
    id: string;
    name: string;
  };
  supplier: {
    id: string;
    name: string;
  } | null;
  updatedAt: string;
}

export interface InventorySummary {
  totalProducts: number;
  totalStockUnits: number;
  healthyProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  movementsToday: number;
}

export interface InventoryOverviewMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: InventorySummary;
  bakeryDatabaseReady?: boolean;
}

export interface InventoryOverviewData {
  products: InventoryProductItem[];
  alerts: InventoryProductItem[];
}

export interface StockMovementItem {
  id: string;
  productId: string;
  product: {
    id: string;
    sku: string;
    name: string;
    unit: string;
    imageUrl: string | null;
    category: {
      id: string;
      name: string;
    };
  };
  supplierId: string | null;
  supplier: {
    id: string;
    name: string;
  } | null;
  type: StockMovementType;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  delta: number;
  unitCost: number | null;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  creator: {
    id: string;
    name: string;
    role: string;
  };
  createdAt: string;
}

export interface StockMovementsMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  bakeryDatabaseReady?: boolean;
}

export interface InventoryOverviewParams {
  q?: string;
  categoryId?: string;
  alertOnly?: boolean;
  stockStatus?: InventoryStockFilter;
  page?: number;
  pageSize?: number;
}

export interface StockMovementsParams {
  q?: string;
  productId?: string;
  type?: StockMovementType | "";
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface StockInPayload {
  productId: string;
  supplierId?: string | null;
  quantity: number;
  unitCost?: number | null;
  notes?: string | null;
}

export interface StockOutPayload {
  productId: string;
  quantity: number;
  notes: string;
}

export interface StockAdjustmentPayload {
  productId: string;
  newStock: number;
  notes: string;
}

export interface StockWastePayload {
  productId: string;
  quantity: number;
  notes: string;
}
