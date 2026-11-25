import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  CreateRecipePayload,
  RecipeListMeta,
  RecipeListParams,
  RecipeRecord,
  UpdateRecipePayload,
} from "@/types/recipe";

export async function listRecipes(params: RecipeListParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.productId) {
    query.set("productId", params.productId);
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
  const result = await apiFetchResult<RecipeRecord[], RecipeListMeta>(
    `/recipes${suffix}`,
  );

  return {
    recipes: result.data,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      total: result.data.length,
      totalPages: 1,
      summary: {
        totalRecipes: result.data.length,
        activeRecipes: result.data.filter((r) => r.isActive).length,
        inactiveRecipes: result.data.filter((r) => !r.isActive).length,
        finishedGoodsWithoutRecipe: 0,
      },
    },
  };
}

export function getRecipeById(id: string) {
  return apiFetch<RecipeRecord>(`/recipes/${id}`);
}

export function createRecipe(input: CreateRecipePayload) {
  return apiFetch<RecipeRecord>("/recipes", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateRecipe(id: string, input: UpdateRecipePayload) {
  return apiFetch<RecipeRecord>(`/recipes/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function updateRecipeStatus(id: string, isActive: boolean) {
  return apiFetch<RecipeRecord>(`/recipes/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function deleteRecipe(id: string) {
  return apiFetch<{ id: string; code: string; name: string }>(`/recipes/${id}`, {
    method: "DELETE",
  });
}
