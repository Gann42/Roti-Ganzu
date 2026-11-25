import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  InventoryOverviewData,
  InventoryOverviewMeta,
  InventoryOverviewParams,
  InventoryProductItem,
  StockAdjustmentPayload,
  StockInPayload,
  StockMovementItem,
  StockMovementsMeta,
  StockMovementsParams,
  StockOutPayload,
  StockWastePayload,
} from "@/types/inventory";

export async function getInventoryOverview(
  params: InventoryOverviewParams = {},
) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.categoryId) {
    query.set("categoryId", params.categoryId);
  }
  if (params.alertOnly) {
    query.set("alertOnly", "true");
  }
  if (params.stockStatus && params.stockStatus !== "all") {
    query.set("stockStatus", params.stockStatus);
  }
  if (params.page !== undefined) {
    query.set("page", String(params.page));
  }
  if (params.pageSize !== undefined) {
    query.set("pageSize", String(params.pageSize));
  }

  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const result = await apiFetchResult<
    InventoryOverviewData,
    InventoryOverviewMeta
  >(`/inventory/overview${suffix}`);

  return {
    products: result.data.products,
    alerts: result.data.alerts,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      total: result.data.products.length,
      totalPages: 1,
      summary: {
        totalProducts: result.data.products.length,
        totalStockUnits: 0,
        healthyProducts: 0,
        lowStockProducts: 0,
        outOfStockProducts: 0,
        movementsToday: 0,
      },
    },
  };
}

export async function listStockMovements(params: StockMovementsParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.productId) {
    query.set("productId", params.productId);
  }
  if (params.type) {
    query.set("type", params.type);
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
  const result = await apiFetchResult<StockMovementItem[], StockMovementsMeta>(
    `/inventory/movements${suffix}`,
  );

  return {
    movements: result.data,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 15,
      total: result.data.length,
      totalPages: 1,
    },
  };
}

export function createStockIn(input: StockInPayload) {
  return apiFetch<StockMovementItem>("/inventory/in", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createStockOut(input: StockOutPayload) {
  return apiFetch<StockMovementItem>("/inventory/out", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createStockAdjustment(input: StockAdjustmentPayload) {
  return apiFetch<StockMovementItem>("/inventory/adjustment", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function createStockWaste(input: StockWastePayload) {
  return apiFetch<StockMovementItem>("/inventory/waste", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateProductMinStock(productId: string, minStock: number) {
  return apiFetch<InventoryProductItem>(
    `/inventory/products/${productId}/min-stock`,
    {
      method: "PATCH",
      body: JSON.stringify({ minStock }),
    },
  );
}
