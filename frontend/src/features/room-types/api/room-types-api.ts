import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type { RoomType, RoomTypeInput, RoomTypeWithCount } from "@/types/room";

interface RoomTypeListMeta {
  page?: number;
  pageSize?: number;
  total: number;
  totalPages?: number;
  active: number;
}

export async function listRoomTypes(params: {
  q?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
} = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.isActive !== undefined) {
    query.set("isActive", String(params.isActive));
  }
  if (params.page !== undefined) {
    query.set("page", String(params.page));
  }
  if (params.pageSize !== undefined) {
    query.set("pageSize", String(params.pageSize));
  }

  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const result = await apiFetchResult<RoomTypeWithCount[], RoomTypeListMeta>(
    `/room-types${suffix}`,
  );

  return {
    roomTypes: result.data,
    meta: result.meta,
  };
}

export function getRoomType(id: string) {
  return apiFetch<RoomTypeWithCount>(`/room-types/${id}`);
}

export function createRoomType(input: RoomTypeInput) {
  return apiFetch<RoomTypeWithCount>("/room-types", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateRoomType(id: string, input: RoomTypeInput) {
  return apiFetch<RoomTypeWithCount>(`/room-types/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function updateRoomTypeStatus(id: string, isActive: boolean) {
  return apiFetch<RoomTypeWithCount>(`/room-types/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function deleteRoomType(id: string) {
  return apiFetch<{ id: string; name: string }>(`/room-types/${id}`, {
    method: "DELETE",
  });
}

export type { RoomType };
