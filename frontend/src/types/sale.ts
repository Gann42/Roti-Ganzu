import type { PurchaseDashboardSummary } from "./purchase";

export type PaymentMethod = "CASH" | "TRANSFER" | "QRIS" | "DEBIT";
export type DiscountType = "NONE" | "PERCENTAGE" | "FIXED";

export interface StoreReceiptInfo {
  storeName: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  receiptHeader: string | null;
  receiptFooter: string | null;
  taxEnabled?: boolean;
  taxRate: number;
  cashierMaxDiscountPercent?: number;
  cashierMaxDiscountAmount?: number;
}

export interface SaleItemDetail {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  costPrice: number | null;
  discountType: DiscountType;
  discountValue: number;
  discount: number;
  subtotal: number;
  netSubtotal: number;
}

export interface SalePaymentDetail {
  id: string;
  paymentCode: string;
  method: PaymentMethod;
  amount: number;
  receivedAmount: number;
  changeAmount: number;
  status: string;
  referenceNumber: string | null;
  paidAt: string;
}

export interface SaleRecord {
  id: string;
  invoiceNumber: string;
  idempotencyKey: string | null;
  cashier: {
    id: string;
    name: string;
    role: string;
  };
  customerName: string | null;
  subtotal: number;
  itemDiscountTotal: number;
  subtotalAfterItemDiscount: number;
  globalDiscountType: DiscountType;
  globalDiscountValue: number;
  globalDiscountAmount: number;
  discount: number;
  taxableAmount: number;
  taxEnabled: boolean;
  taxRate: number;
  tax: number;
  totalAmount: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: PaymentMethod;
  status: string;
  notes: string | null;
  soldAt: string;
  createdAt: string;
  itemCount: number;
  totalQuantity: number;
  items: SaleItemDetail[];
  payments: SalePaymentDetail[];
  store?: StoreReceiptInfo;
}

export interface PaymentBreakdownItem {
  method: PaymentMethod;
  count: number;
  totalAmount: number;
}

export interface SaleListSummary {
  totalTransactions: number;
  totalRevenue: number;
  totalItemsSold: number;
  paymentBreakdown: PaymentBreakdownItem[];
}

export interface SaleListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: SaleListSummary;
  bakeryDatabaseReady?: boolean;
}

export interface SaleListParams {
  q?: string;
  paymentMethod?: PaymentMethod | "";
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface CreateSalePayload {
  idempotencyKey: string;
  items: Array<{
    productId: string;
    quantity: number;
    unitPrice?: number;
    discountedPrice?: number;
    discountType?: DiscountType;
    discountValue?: number;
  }>;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  paymentConfirmed: boolean;
  referenceNumber?: string | null;
  globalDiscountType?: DiscountType;
  globalDiscountValue?: number;
  discount?: number;
  expectedTotal?: number;
  customerName?: string | null;
  notes?: string | null;
}

export interface BakeryDashboardSummary {
  scope: "STORE" | "CASHIER";
  today: {
    salesTotal: number;
    transactionCount: number;
    itemsSold: number;
  };
  overall: {
    totalRevenue: number;
    totalTransactions: number;
    averageOrderValue: number;
  };
  grossProfit: {
    status: "ACCURATE" | "PARTIAL" | "UNAVAILABLE" | "EMPTY";
    netSales: number;
    coveredNetSales: number;
    totalCogs: number | null;
    grossProfit: number | null;
    grossMarginPercent: number | null;
    missingSnapshotSalesCount: number;
    warning: string | null;
  } | null;
  paymentMethods: PaymentBreakdownItem[];
  topProducts: Array<{
    productId: string;
    productSku: string;
    productName: string;
    totalQuantity: number;
    totalRevenue: number;
  }>;
  recentSales: SaleRecord[];
  inventorySnapshot: {
    totalProducts: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  lowStockAlerts: Array<{
    id: string;
    sku: string;
    name: string;
    unit: string;
    stock: number;
    minStock: number;
  }>;
  dailyTrend: Array<{
    date: string;
    transactions: number;
    revenue: number;
  }>;
  purchaseSummary?: PurchaseDashboardSummary | null;
  bakeryDatabaseReady?: boolean;
}
