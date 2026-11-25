import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  BakeryDashboardSummary,
  CreateSalePayload,
  SaleListMeta,
  SaleListParams,
  SaleRecord,
} from "@/types/sale";

export async function createSale(payload: CreateSalePayload) {
  const result = await apiFetchResult<SaleRecord, { idempotentReplay?: boolean }>(
    "/sales",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  return {
    sale: result.data,
    idempotentReplay: Boolean(result.meta?.idempotentReplay),
  };
}

export async function listSales(params: SaleListParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.paymentMethod) {
    query.set("paymentMethod", params.paymentMethod);
  }
  if (params.startDate) {
    query.set("startDate", params.startDate);
  }
  if (params.endDate) {
    query.set("endDate", params.endDate);
  }
  if (params.page !== undefined) {
    query.set("page", String(params.page));
  }
  if (params.pageSize !== undefined) {
    query.set("pageSize", String(params.pageSize));
  }

  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const result = await apiFetchResult<SaleRecord[], SaleListMeta>(
    `/sales${suffix}`,
  );

  return {
    sales: result.data,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      total: result.data.length,
      totalPages: 1,
      summary: {
        totalTransactions: result.data.length,
        totalRevenue: 0,
        totalItemsSold: 0,
        paymentBreakdown: [],
      },
    },
  };
}

export function getSaleById(id: string) {
  return apiFetch<SaleRecord>(`/sales/${id}`);
}

export function getBakeryDashboardSummary(days = 7) {
  return apiFetch<BakeryDashboardSummary>(`/sales/dashboard-summary?days=${days}`);
}

export interface CreateMidtransSnapPayload {
  grossAmount: number;
  discount?: number;
  customerName?: string | null;
  items?: Array<{
    id: string;
    name: string;
    price: number;
    quantity: number;
  }>;
  orderId?: string;
}

export interface MidtransConfigData {
  enabled: boolean;
  isProduction: boolean;
  clientKey: string;
  snapUrl: string;
}

export interface MidtransSnapData {
  token: string;
  redirectUrl: string;
  orderId: string;
}

export interface MidtransStatusData {
  orderId: string;
  transactionId?: string;
  transactionStatus: string;
  paymentType?: string;
  bank?: string;
  vaNumber?: string;
  grossAmount?: string;
  isPaid: boolean;
  statusMessage?: string;
}

export function getMidtransConfig() {
  return apiFetch<MidtransConfigData>("/sales/midtrans/config");
}

export async function createMidtransSnapToken(payload: CreateMidtransSnapPayload) {
  const result = await apiFetchResult<MidtransSnapData>("/sales/midtrans/snap-token", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return result.data;
}

export async function checkMidtransStatus(orderId: string) {
  const result = await apiFetchResult<MidtransStatusData>(
    `/sales/midtrans/status/${encodeURIComponent(orderId)}`,
  );
  return result.data;
}

