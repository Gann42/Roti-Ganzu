export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  productCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategorySummary {
  totalCategories: number;
  activeCategories: number;
  inactiveCategories: number;
  totalLinkedProducts: number;
}

export interface CategoryListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: CategorySummary;
  bakeryDatabaseReady?: boolean;
}

export interface CategoryListParams {
  q?: string;
  isActive?: "" | "true" | "false";
  page?: number;
  pageSize?: number;
}

export interface CategoryPayload {
  name: string;
  description?: string | null;
  isActive?: boolean;
}
