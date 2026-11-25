import type { PaymentMethod } from "./sale";

export type PurchaseStatus =
  | "DRAFT"
  | "ORDERED"
  | "PARTIALLY_RECEIVED"
  | "RECEIVED"
  | "CANCELLED";

export type PurchasePaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID";

export interface PurchaseItemRecord {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  remainingQuantity: number;
  unitCost: number;
  subtotal: number;
  notes: string | null;
}

export interface PurchaseReceiptItemRecord {
  id: string;
  purchaseItemId: string;
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  quantityReceived: number;
  unitCost: number;
  stockBefore: number;
  stockAfter: number;
}

export interface PurchaseReceiptRecord {
  id: string;
  receiptNumber: string;
  receivedAt: string;
  notes: string | null;
  receiver: { id: string; name: string; role: string };
  items: PurchaseReceiptItemRecord[];
  totalQuantityReceived: number;
}

export interface PurchasePaymentRecord {
  id: string;
  paymentNumber: string;
  amount: number;
  method: PaymentMethod;
  paidAt: string;
  referenceNumber: string | null;
  notes: string | null;
  creator: { id: string; name: string; role: string };
}

export interface PurchaseRecord {
  id: string;
  purchaseNumber: string;
  supplierId: string;
  supplier: {
    id: string;
    name: string;
    contactPerson: string | null;
    phone: string;
    email: string | null;
    address: string | null;
    isActive: boolean;
  };
  status: PurchaseStatus;
  paymentStatus: PurchasePaymentStatus;
  purchaseDate: string;
  expectedDate: string | null;
  orderedAt: string | null;
  receivedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  subtotal: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  notes: string | null;
  creator: { id: string; name: string; role: string };
  updater: { id: string; name: string; role: string } | null;
  items: PurchaseItemRecord[];
  receipts: PurchaseReceiptRecord[];
  payments: PurchasePaymentRecord[];
  totalOrderedQuantity: number;
  totalReceivedQuantity: number;
  totalRemainingQuantity: number;
  createdAt: string;
  updatedAt: string;
}

export interface PurchaseDashboardSummary {
  monthlyTotalAmount: number;
  monthlyPurchaseCount: number;
  totalPurchaseCount: number;
  unpaidPurchaseCount: number;
  totalRemainingPayable: number;
  activeSupplierCount: number;
  recentPurchases: Array<{
    id: string;
    purchaseNumber: string;
    supplierName: string;
    status: PurchaseStatus;
    paymentStatus: PurchasePaymentStatus;
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    purchaseDate: string;
    itemCount: number;
  }>;
}

export interface PurchaseListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: PurchaseDashboardSummary;
  bakeryDatabaseReady?: boolean;
}

export interface PurchaseListParams {
  q?: string;
  supplierId?: string;
  status?: PurchaseStatus | "";
  paymentStatus?: PurchasePaymentStatus | "";
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface PurchaseFormItemInput {
  productId: string;
  orderedQuantity: number;
  unitCost: number;
  notes?: string | null;
}

export interface CreatePurchasePayload {
  idempotencyKey?: string;
  supplierId: string;
  status: "DRAFT" | "ORDERED";
  purchaseDate?: string | null;
  expectedDate?: string | null;
  notes?: string | null;
  items: PurchaseFormItemInput[];
}

export interface UpdatePurchasePayload {
  supplierId: string;
  purchaseDate?: string | null;
  expectedDate?: string | null;
  notes?: string | null;
  items: PurchaseFormItemInput[];
}

export interface ReceivePurchasePayload {
  idempotencyKey: string;
  receivedAt?: string | null;
  notes?: string | null;
  items: Array<{
    purchaseItemId: string;
    quantityReceived: number;
  }>;
}

export interface RecordPurchasePaymentPayload {
  idempotencyKey: string;
  amount: number;
  method: PaymentMethod;
  paidAt?: string | null;
  referenceNumber?: string | null;
  notes?: string | null;
}
