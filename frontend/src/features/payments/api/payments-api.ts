import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  CreatePaymentInput,
  PaymentItem,
  PaymentListMeta,
  PaymentListParams,
  UpdatePaymentStatusInput,
} from "@/types/payment";

export async function listPayments(params: PaymentListParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.reservationId) {
    query.set("reservationId", params.reservationId);
  }
  if (params.paymentMethod) {
    query.set("paymentMethod", params.paymentMethod);
  }
  if (params.paymentType) {
    query.set("paymentType", params.paymentType);
  }
  if (params.paymentStatus) {
    query.set("paymentStatus", params.paymentStatus);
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
  const result = await apiFetchResult<PaymentItem[], PaymentListMeta>(
    `/payments${suffix}`,
  );

  return {
    payments: result.data,
    meta: result.meta,
  };
}

export function getPayment(id: string) {
  return apiFetch<PaymentItem>(`/payments/${id}`);
}

export function createPayment(input: CreatePaymentInput) {
  return apiFetch<PaymentItem>("/payments", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updatePaymentStatus(
  id: string,
  input: UpdatePaymentStatusInput,
) {
  return apiFetch<PaymentItem>(`/payments/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deletePayment(id: string) {
  return apiFetch<PaymentItem>(`/payments/${id}`, {
    method: "DELETE",
  });
}

