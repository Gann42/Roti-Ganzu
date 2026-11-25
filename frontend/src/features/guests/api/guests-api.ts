import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  GuestInput,
  GuestListMeta,
  GuestWithCount,
} from "@/types/guest";

export async function listGuests(
  params: {
    q?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.page !== undefined) {
    query.set("page", String(params.page));
  }
  if (params.pageSize !== undefined) {
    query.set("pageSize", String(params.pageSize));
  }

  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const result = await apiFetchResult<GuestWithCount[], GuestListMeta>(
    `/guests${suffix}`,
  );

  return {
    guests: result.data,
    meta: result.meta,
  };
}

export function getGuest(id: string) {
  return apiFetch<GuestWithCount>(`/guests/${id}`);
}

export function createGuest(input: GuestInput) {
  return apiFetch<GuestWithCount>("/guests", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateGuest(id: string, input: GuestInput) {
  return apiFetch<GuestWithCount>(`/guests/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function deleteGuest(id: string) {
  return apiFetch<{ id: string; fullName: string }>(`/guests/${id}`, {
    method: "DELETE",
  });
}
