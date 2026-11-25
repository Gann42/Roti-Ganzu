import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  SupplierItem,
  SupplierListMeta,
  SupplierListParams,
  SupplierPayload,
} from "@/types/supplier";

export async function listSuppliers(params: SupplierListParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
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
  const result = await apiFetchResult<SupplierItem[], SupplierListMeta>(
    `/suppliers${suffix}`,
  );

  return {
    suppliers: result.data,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      total: result.data.length,
      totalPages: 1,
      summary: {
        totalSuppliers: result.data.length,
        activeSuppliers: result.data.filter((s) => s.isActive).length,
        inactiveSuppliers: result.data.filter((s) => !s.isActive).length,
        linkedProducts: result.data.reduce(
          (sum, s) => sum + s.productCount,
          0,
        ),
      },
    },
  };
}

export function createSupplier(input: SupplierPayload) {
  return apiFetch<SupplierItem>("/suppliers", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateSupplier(id: string, input: SupplierPayload) {
  return apiFetch<SupplierItem>(`/suppliers/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function updateSupplierStatus(id: string, isActive: boolean) {
  return apiFetch<SupplierItem>(`/suppliers/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function deleteSupplier(id: string) {
  return apiFetch<SupplierItem>(`/suppliers/${id}`, {
    method: "DELETE",
  });
}
