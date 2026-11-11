import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  Room,
  RoomInput,
  RoomListMeta,
  RoomListParams,
  RoomStatus,
} from "@/types/room";

function buildRoomQuery(params: RoomListParams) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.roomTypeId) {
    query.set("roomTypeId", params.roomTypeId);
  }
  if (params.floor !== undefined && params.floor !== "") {
    query.set("floor", String(params.floor));
  }
  if (params.status) {
    query.set("status", params.status);
  }
  query.set("page", String(params.page ?? 1));
  query.set("pageSize", String(params.pageSize ?? 10));

  return query.toString();
}

export async function listRooms(params: RoomListParams = {}) {
  const result = await apiFetchResult<Room[], RoomListMeta>(
    `/rooms?${buildRoomQuery(params)}`,
  );

  return {
    rooms: result.data,
    meta: result.meta,
  };
}

export function getRoom(id: string) {
  return apiFetch<Room>(`/rooms/${id}`);
}

export function createRoom(input: RoomInput) {
  return apiFetch<Room>("/rooms", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateRoom(id: string, input: Omit<RoomInput, "status">) {
  return apiFetch<Room>(`/rooms/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function updateRoomStatus(id: string, status: RoomStatus) {
  return apiFetch<Room>(`/rooms/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function deleteRoom(id: string) {
  return apiFetch<{ id: string; roomNumber: string }>(`/rooms/${id}`, {
    method: "DELETE",
  });
}
