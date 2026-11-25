import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  BakeryActivityLogFiltersData,
  BakeryActivityLogItem,
  BakeryActivityLogListParams,
  BakeryActivityLogMeta,
} from "@/types/bakery-activity-log";

export async function listBakeryActivityLogs(
  params: BakeryActivityLogListParams = {},
) {
  const query = new URLSearchParams();

  if (params.q?.trim()) query.set("q", params.q.trim());
  if (params.userId) query.set("userId", params.userId);
  if (params.action) query.set("action", params.action);
  if (params.startDate) query.set("startDate", params.startDate);
  if (params.endDate) query.set("endDate", params.endDate);
  if (params.page !== undefined) query.set("page", String(params.page));
  if (params.pageSize !== undefined) {
    query.set("pageSize", String(params.pageSize));
  }

  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const result = await apiFetchResult<
    BakeryActivityLogItem[],
    BakeryActivityLogMeta
  >(`/bakery-activity-logs${suffix}`);

  return {
    logs: result.data,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 15,
      total: result.data.length,
      totalPages: 1,
      scope: "ALL" as const,
    },
  };
}

export function getBakeryActivityLogFilters() {
  return apiFetch<BakeryActivityLogFiltersData>(
    "/bakery-activity-logs/filters",
  );
}

export function getBakeryActivityLogById(id: string) {
  return apiFetch<BakeryActivityLogItem>(`/bakery-activity-logs/${id}`);
}
