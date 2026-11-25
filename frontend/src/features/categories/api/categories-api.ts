import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  CategoryItem,
  CategoryListMeta,
  CategoryListParams,
  CategoryPayload,
} from "@/types/category";

export async function listCategories(params: CategoryListParams = {}) {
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
  const result = await apiFetchResult<CategoryItem[], CategoryListMeta>(
    `/categories${suffix}`,
  );

  return {
    categories: result.data,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      total: result.data.length,
      totalPages: 1,
      summary: {
        totalCategories: result.data.length,
        activeCategories: result.data.filter((c) => c.isActive).length,
        inactiveCategories: result.data.filter((c) => !c.isActive).length,
        totalLinkedProducts: result.data.reduce(
          (sum, c) => sum + c.productCount,
          0,
        ),
      },
    },
  };
}

export function createCategory(input: CategoryPayload) {
  return apiFetch<CategoryItem>("/categories", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateCategory(id: string, input: CategoryPayload) {
  return apiFetch<CategoryItem>(`/categories/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function updateCategoryStatus(id: string, isActive: boolean) {
  return apiFetch<CategoryItem>(`/categories/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function deleteCategory(id: string) {
  return apiFetch<CategoryItem>(`/categories/${id}`, {
    method: "DELETE",
  });
}
