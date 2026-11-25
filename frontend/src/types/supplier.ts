export interface SupplierItem {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  productCount: number;
  stockMovementCount: number;
  purchaseCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierSummary {
  totalSuppliers: number;
  activeSuppliers: number;
  inactiveSuppliers: number;
  linkedProducts: number;
}

export interface SupplierListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: SupplierSummary;
  bakeryDatabaseReady?: boolean;
}

export interface SupplierListParams {
  q?: string;
  isActive?: "" | "true" | "false";
  page?: number;
  pageSize?: number;
}

export interface SupplierPayload {
  name: string;
  contactPerson?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  isActive?: boolean;
}
