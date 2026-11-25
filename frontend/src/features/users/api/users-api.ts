import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  CreateUserInput,
  UpdateUserInput,
  UserItem,
  UserListMeta,
  UserListParams,
} from "@/types/user";

export async function listUsers(params: UserListParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.role) {
    query.set("role", params.role);
  }
  if (params.isActive === "true" || params.isActive === "false") {
    query.set("isActive", params.isActive);
  }
  if (params.page !== undefined) {
    query.set("page", String(params.page));
  }
  if (params.pageSize !== undefined) {
    query.set("pageSize", String(params.pageSize));
  }

  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const result = await apiFetchResult<UserItem[], UserListMeta>(
    `/users${suffix}`,
  );

  return {
    users: result.data,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      total: result.data.length,
      totalPages: 1,
      summary: {
        totalUsers: result.data.length,
        activeAdmins: result.data.filter(
          (u) => u.role === "ADMIN" && u.isActive,
        ).length,
        activeCashiers: result.data.filter(
          (u) => u.role === "CASHIER" && u.isActive,
        ).length,
        inactiveUsers: result.data.filter((u) => !u.isActive).length,
      },
    },
  };
}

export function createUser(input: CreateUserInput) {
  return apiFetch<UserItem>("/users", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateUser(id: string, input: UpdateUserInput) {
  return apiFetch<UserItem>(`/users/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function updateUserStatus(id: string, isActive: boolean) {
  return apiFetch<UserItem>(`/users/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function resetUserPassword(id: string, password: string) {
  return apiFetch<UserItem>(`/users/${id}/password`, {
    method: "PATCH",
    body: JSON.stringify({ password }),
  });
}

export function deleteUser(id: string) {
  return apiFetch<UserItem>(`/users/${id}`, {
    method: "DELETE",
  });
}
