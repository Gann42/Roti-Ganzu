import type { DiscountType } from "@/lib/pricing";

export type StockFilter = "all" | "available" | "low" | "out";

export type ProductType = "FINISHED_GOOD" | "RAW_MATERIAL";

export interface ProductItem {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  productType: ProductType;
  categoryId: string;
  category: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
  };
  supplierId: string | null;
  supplier: {
    id: string;
    name: string;
    isActive: boolean;
  } | null;
  description: string | null;
  unit: string;
  costPrice: number | null;
  sellingPrice: number;
  discountEnabled: boolean;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  discountedPrice: number;
  stock: number;
  minStock: number;
  isLowStock: boolean;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductSummary {
  totalProducts: number;
  activeProducts: number;
  unavailableProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  finishedGoodProducts?: number;
  rawMaterialProducts?: number;
}

export interface ProductListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: ProductSummary;
  bakeryDatabaseReady?: boolean;
}

export interface ProductListParams {
  q?: string;
  categoryId?: string;
  supplierId?: string;
  productType?: ProductType | "";
  isActive?: "" | "true" | "false";
  stockStatus?: StockFilter;
  page?: number;
  pageSize?: number;
}

export interface ProductPayload {
  name: string;
  sku: string;
  barcode?: string | null;
  productType?: ProductType;
  categoryId: string;
  supplierId?: string | null;
  description?: string | null;
  unit?: string;
  costPrice: number;
  sellingPrice: number;
  discountEnabled?: boolean;
  discountType?: DiscountType;
  discountValue?: number;
  stock: number;
  minStock: number;
  imageUrl?: string | null;
  isActive?: boolean;
}

export interface UploadedImageResponse {
  imageUrl: string;
  fileName: string;
  size: number;
  mimeType: string;
}
