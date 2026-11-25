import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  CreateReservationInput,
  ReservationDetail,
  ReservationItem,
  ReservationListMeta,
  ReservationListParams,
  UpdateReservationInput,
  UpdateReservationStatusInput,
} from "@/types/reservation";

export async function listReservations(params: ReservationListParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.status) {
    query.set("status", params.status);
  }
  if (params.roomId) {
    query.set("roomId", params.roomId);
  }
  if (params.roomTypeId) {
    query.set("roomTypeId", params.roomTypeId);
  }
  if (params.guestId) {
    query.set("guestId", params.guestId);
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
  const result = await apiFetchResult<ReservationItem[], ReservationListMeta>(
    `/reservations${suffix}`,
  );

  return {
    reservations: result.data,
    meta: result.meta,
  };
}

export function getReservation(id: string) {
  return apiFetch<ReservationDetail>(`/reservations/${id}`);
}

export function createReservation(input: CreateReservationInput) {
  return apiFetch<ReservationDetail>("/reservations", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateReservation(id: string, input: UpdateReservationInput) {
  return apiFetch<ReservationDetail>(`/reservations/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function updateReservationStatus(
  id: string,
  input: UpdateReservationStatusInput,
) {
  return apiFetch<ReservationDetail>(`/reservations/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteReservation(id: string) {
  return apiFetch<ReservationDetail>(`/reservations/${id}`, {
    method: "DELETE",
  });
}

