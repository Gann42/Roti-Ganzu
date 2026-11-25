import { apiFetch, apiFetchResult } from "@/lib/api-client";
import type {
  ActivityLogItem,
  ActivityLogListParams,
  ActivityLogMeta,
  DashboardData,
} from "@/types/dashboard";

export function fetchDashboard(days = 14) {
  return apiFetch<DashboardData>(`/dashboard?days=${days}`);
}

export async function listActivityLogs(params: ActivityLogListParams = {}) {
  const query = new URLSearchParams();

  if (params.q?.trim()) {
    query.set("q", params.q.trim());
  }
  if (params.action?.trim()) {
    query.set("action", params.action.trim());
  }
  if (params.entity?.trim()) {
    query.set("entity", params.entity.trim());
  }
  if (params.page !== undefined) {
    query.set("page", String(params.page));
  }
  if (params.pageSize !== undefined) {
    query.set("pageSize", String(params.pageSize));
  }

  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const result = await apiFetchResult<ActivityLogItem[], ActivityLogMeta>(
    `/activity-logs${suffix}`,
  );

  return {
    logs: result.data,
    meta: result.meta ?? {
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 20,
      total: result.data.length,
      totalPages: 1,
      actions: [],
      entities: [],
    },
  };
}
