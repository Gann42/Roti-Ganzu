import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  CheckInDetailResult,
  CheckInOutListParams,
  CheckInOutListResult,
  CheckInOutMeta,
  CheckInOutReservation,
  CheckOutSummaryResult,
  ProcessCheckInInput,
  ProcessCheckOutInput,
} from "@/types/check-in-out";

function buildQueueQuery(params: CheckInOutListParams) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.date) {
    query.set("date", params.date);
  }
  if (params.page !== undefined) {
    query.set("page", String(params.page));
  }
  if (params.pageSize !== undefined) {
    query.set("pageSize", String(params.pageSize));
  }

  return query.size > 0 ? `?${query.toString()}` : "";
}

export async function listCheckIn(
  params: CheckInOutListParams = {},
): Promise<CheckInOutListResult> {
  const result = await apiFetchResult<CheckInOutReservation[], CheckInOutMeta>(
    `/check-in${buildQueueQuery(params)}`,
  );

  return {
    reservations: result.data,
    meta: result.meta,
  };
}

export function getCheckInDetail(id: string) {
  return apiFetch<CheckInDetailResult>(`/check-in/${id}`);
}

export function processCheckIn(id: string, input: ProcessCheckInInput) {
  return apiFetch<CheckInOutReservation>(`/check-in/${id}`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function listCheckOut(
  params: CheckInOutListParams = {},
): Promise<CheckInOutListResult> {
  const result = await apiFetchResult<CheckInOutReservation[], CheckInOutMeta>(
    `/check-out${buildQueueQuery(params)}`,
  );

  return {
    reservations: result.data,
    meta: result.meta,
  };
}

export function getCheckOutSummary(id: string) {
  return apiFetch<CheckOutSummaryResult>(`/check-out/${id}/summary`);
}

export function processCheckOut(id: string, input: ProcessCheckOutInput) {
  return apiFetch<CheckInOutReservation>(`/check-out/${id}`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
