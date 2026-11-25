import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  CreateProductionPayload,
  ProductionListMeta,
  ProductionListParams,
  ProductionPreview,
  ProductionRecord,
} from "@/types/production";

export function previewProduction(params: {
  productId: string;
  batchCount?: number;
  targetQuantity?: number;
}) {
  const query = new URLSearchParams({ productId: params.productId });
  if (params.batchCount !== undefined) {
    query.set("batchCount", String(params.batchCount));
  }
  if (params.targetQuantity !== undefined) {
    query.set("targetQuantity", String(params.targetQuantity));
  }
  return apiFetch<ProductionPreview>(`/productions/preview?${query.toString()}`);
}

export async function listProductions(params: ProductionListParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.productId) {
    query.set("productId", params.productId);
  }
  if (params.recipeId) {
    query.set("recipeId", params.recipeId);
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
  const result = await apiFetchResult<ProductionRecord[], ProductionListMeta>(
    `/productions${suffix}`,
  );

  return {
    productions: result.data,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      total: result.data.length,
      totalPages: 1,
      summary: {
        totalProductions: result.data.length,
        totalBatches: 0,
        totalUnitsProduced: 0,
        totalProductionCost: 0,
      },
    },
  };
}

export function getProductionById(id: string) {
  return apiFetch<ProductionRecord>(`/productions/${id}`);
}

export async function createProduction(input: CreateProductionPayload) {
  const result = await apiFetchResult<ProductionRecord, { replayed?: boolean }>(
    "/productions",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
  return {
    production: result.data,
    replayed: Boolean(result.meta?.replayed),
  };
}
