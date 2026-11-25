export interface BakeryActivityLogItem {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  description: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    role: string;
  };
}

export interface BakeryActivityLogMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  scope: "ALL" | "SELF_OPERATIONAL";
  bakeryDatabaseReady?: boolean;
}

export interface BakeryActivityLogFiltersData {
  users: Array<{
    id: string;
    name: string;
    role: string;
  }>;
  actions: string[];
}

export interface BakeryActivityLogListParams {
  q?: string;
  userId?: string;
  action?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}
