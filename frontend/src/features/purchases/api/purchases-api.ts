import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  CreatePurchasePayload,
  PurchaseDashboardSummary,
  PurchaseListMeta,
  PurchaseListParams,
  PurchasePaymentRecord,
  PurchaseReceiptRecord,
  PurchaseRecord,
  ReceivePurchasePayload,
  RecordPurchasePaymentPayload,
  UpdatePurchasePayload,
} from "@/types/purchase";

export async function listPurchases(params: PurchaseListParams = {}): Promise<{
  purchases: PurchaseRecord[];
  meta: PurchaseListMeta;
}> {
  const search = new URLSearchParams();
  if (params.q && params.q.trim()) search.set("q", params.q.trim());
  if (params.supplierId) search.set("supplierId", params.supplierId);
  if (params.status) search.set("status", params.status);
  if (params.paymentStatus) search.set("paymentStatus", params.paymentStatus);
  if (params.startDate) search.set("startDate", params.startDate);
  if (params.endDate) search.set("endDate", params.endDate);
  if (params.page) search.set("page", String(params.page));
  if (params.pageSize) search.set("pageSize", String(params.pageSize));

  const qs = search.toString();
  const res = await apiFetchResult<PurchaseRecord[], PurchaseListMeta>(
    `/purchases${qs ? `?${qs}` : ""}`,
  );

  const meta: PurchaseListMeta = res.meta ?? {
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 10,
    total: res.data.length,
    totalPages: 1,
    summary: {
      monthlyTotalAmount: 0,
      monthlyPurchaseCount: 0,
      totalPurchaseCount: 0,
      unpaidPurchaseCount: 0,
      totalRemainingPayable: 0,
      activeSupplierCount: 0,
      recentPurchases: [],
    },
  };

  return { purchases: res.data, meta };
}

export function getPurchaseSummary(): Promise<PurchaseDashboardSummary> {
  return apiFetch<PurchaseDashboardSummary>("/purchases/summary");
}

export function getPurchaseById(id: string): Promise<PurchaseRecord> {
  return apiFetch<PurchaseRecord>(`/purchases/${id}`);
}

export function createPurchase(
  payload: CreatePurchasePayload,
): Promise<PurchaseRecord> {
  return apiFetch<PurchaseRecord>("/purchases", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updatePurchase(
  id: string,
  payload: UpdatePurchasePayload,
): Promise<PurchaseRecord> {
  return apiFetch<PurchaseRecord>(`/purchases/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function updatePurchaseStatus(
  id: string,
  payload: { status: "ORDERED" | "CANCELLED"; cancelReason?: string | null },
): Promise<PurchaseRecord> {
  return apiFetch<PurchaseRecord>(`/purchases/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function receivePurchaseGoods(
  id: string,
  payload: ReceivePurchasePayload,
): Promise<{ purchase: PurchaseRecord; receipt: PurchaseReceiptRecord }> {
  return apiFetch<{
    purchase: PurchaseRecord;
    receipt: PurchaseReceiptRecord;
  }>(`/purchases/${id}/receive`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function recordPurchasePayment(
  id: string,
  payload: RecordPurchasePaymentPayload,
): Promise<{ purchase: PurchaseRecord; payment: PurchasePaymentRecord }> {
  return apiFetch<{
    purchase: PurchaseRecord;
    payment: PurchasePaymentRecord;
  }>(`/purchases/${id}/payments`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
