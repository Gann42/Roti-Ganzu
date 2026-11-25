import { apiFetch, resolveApiBaseUrl } from "@/lib/api-client";
import type {
  BakerySalesReportData,
  BakerySalesReportParams,
  ProductionCostingReportData,
  ReportExportType,
} from "@/types/bakery-reports";

function buildReportQuery(
  params: BakerySalesReportParams & { type?: ReportExportType },
) {
  const query = new URLSearchParams();
  query.set("preset", params.preset);

  if (params.preset === "custom") {
    if (params.startDate) query.set("startDate", params.startDate);
    if (params.endDate) query.set("endDate", params.endDate);
  }
  if (params.paymentMethod) {
    query.set("paymentMethod", params.paymentMethod);
  }
  if (params.type) {
    query.set("type", params.type);
  }

  return query.toString();
}

export function fetchBakerySalesReport(params: BakerySalesReportParams) {
  const qs = buildReportQuery(params);
  return apiFetch<BakerySalesReportData>(`/bakery-reports/sales?${qs}`);
}

export function fetchBakeryProductionCosting(params: {
  preset: BakerySalesReportParams["preset"];
  startDate?: string;
  endDate?: string;
  productId?: string;
}) {
  const query = new URLSearchParams();
  query.set("preset", params.preset);
  if (params.preset === "custom") {
    if (params.startDate) query.set("startDate", params.startDate);
    if (params.endDate) query.set("endDate", params.endDate);
  }
  if (params.productId) {
    query.set("productId", params.productId);
  }
  return apiFetch<ProductionCostingReportData>(
    `/bakery-reports/production-costing?${query.toString()}`,
  );
}

export async function downloadBakeryReportCsv(
  params: BakerySalesReportParams,
  type: ReportExportType,
): Promise<string> {
  const qs = buildReportQuery({ ...params, type });
  const response = await fetch(
    `${resolveApiBaseUrl()}/bakery-reports/export?${qs}`,
    {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    },
  );

  if (!response.ok) {
    const errPayload = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(errPayload?.message ?? "Gagal mengekspor laporan CSV.");
  }

  const disposition = response.headers.get("content-disposition") ?? "";
  const match = disposition.match(/filename="([^"]+)"/i);
  const fileName = match?.[1] ?? `ganzu-bakery-laporan-${type}.csv`;

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return fileName;
}
