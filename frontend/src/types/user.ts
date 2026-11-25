import type { AuthUser, UserRole } from "@/types/auth";

export type UserItem = AuthUser;

export interface UserListSummary {
  totalUsers: number;
  activeAdmins: number;
  activeCashiers: number;
  inactiveUsers: number;
}

export interface UserListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: UserListSummary;
  bakeryDatabaseReady?: boolean;
}

export interface UserListParams {
  q?: string;
  role?: UserRole | "";
  isActive?: "" | "true" | "false";
  page?: number;
  pageSize?: number;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  isActive?: boolean;
}

export interface UpdateUserInput {
  name: string;
  email: string;
  role: UserRole;
  isActive?: boolean;
}
