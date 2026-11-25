import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  ProductItem,
  ProductListMeta,
  ProductListParams,
  ProductPayload,
  UploadedImageResponse,
} from "@/types/product";

export async function listProducts(params: ProductListParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.categoryId) {
    query.set("categoryId", params.categoryId);
  }
  if (params.supplierId) {
    query.set("supplierId", params.supplierId);
  }
  if (
    params.productType === "FINISHED_GOOD" ||
    params.productType === "RAW_MATERIAL"
  ) {
    query.set("productType", params.productType);
  }
  if (params.isActive === "true" || params.isActive === "false") {
    query.set("isActive", params.isActive);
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
  const result = await apiFetchResult<ProductItem[], ProductListMeta>(
    `/products${suffix}`,
  );

  return {
    products: result.data,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 10,
      total: result.data.length,
      totalPages: 1,
      summary: {
        totalProducts: result.data.length,
        activeProducts: result.data.filter((p) => p.isActive).length,
        unavailableProducts: result.data.filter((p) => !p.isActive).length,
        lowStockProducts: result.data.filter((p) => p.isLowStock).length,
        outOfStockProducts: result.data.filter((p) => p.stock === 0).length,
        finishedGoodProducts: result.data.filter(
          (p) => p.productType !== "RAW_MATERIAL",
        ).length,
        rawMaterialProducts: result.data.filter(
          (p) => p.productType === "RAW_MATERIAL",
        ).length,
      },
    },
  };
}

export function createProduct(input: ProductPayload) {
  return apiFetch<ProductItem>("/products", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateProduct(id: string, input: ProductPayload) {
  return apiFetch<ProductItem>(`/products/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function updateProductStatus(id: string, isActive: boolean) {
  return apiFetch<ProductItem>(`/products/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
}

export function deleteProduct(id: string) {
  return apiFetch<ProductItem>(`/products/${id}`, {
    method: "DELETE",
  });
}

export function uploadProductImage(payload: {
  fileName: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  dataBase64: string;
}) {
  return apiFetch<UploadedImageResponse>("/products/upload-image", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
