import { apiFetch, resolveApiBaseUrl } from "@/lib/api-client";
import type { DashboardReportData, ReportFilterParams } from "@/types/reports";

function buildQueryString(params: ReportFilterParams = {}) {
  const query = new URLSearchParams();
  if (params.startDate) query.set("startDate", params.startDate);
  if (params.endDate) query.set("endDate", params.endDate);
  if (params.roomTypeId) query.set("roomTypeId", params.roomTypeId);

  return query.size > 0 ? `?${query.toString()}` : "";
}

export function fetchDashboardReport(params: ReportFilterParams = {}) {
  return apiFetch<DashboardReportData>(
    `/reports/dashboard${buildQueryString(params)}`,
  );
}

export async function downloadReportCsv(
  path: string,
  filename: string,
  params: ReportFilterParams = {},
) {
  const queryStr = buildQueryString(params);
  const url = `${resolveApiBaseUrl()}${path}${queryStr}`;

  const res = await fetch(url, {
    method: "GET",
    credentials: "include",
    headers: {
      Accept: "text/csv, */*",
    },
  });

  if (!res.ok) {
    const errorBody = (await res.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(errorBody.message || `Gagal mengunduh CSV (${res.status})`);
  }

  const blob = await res.blob();
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = downloadUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(downloadUrl);
  document.body.removeChild(a);
}
