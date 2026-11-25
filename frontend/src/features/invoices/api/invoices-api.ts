import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type { PaginationMeta } from "@/types/reservation";
import type {
  CreateInvoiceInput,
  InvoiceDetail,
  InvoiceListParams,
  InvoiceSummaryItem,
} from "@/types/invoice";

export async function listInvoices(params: InvoiceListParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.reservationId) {
    query.set("reservationId", params.reservationId);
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
  const result = await apiFetchResult<InvoiceSummaryItem[], PaginationMeta>(
    `/invoices${suffix}`,
  );

  return {
    invoices: result.data,
    meta: result.meta,
  };
}

export function getInvoice(id: string) {
  return apiFetch<InvoiceDetail>(`/invoices/${id}`);
}

export function createInvoice(input: CreateInvoiceInput) {
  return apiFetch<InvoiceDetail>("/invoices", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

