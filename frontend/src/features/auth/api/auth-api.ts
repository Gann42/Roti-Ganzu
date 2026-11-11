import { apiFetch } from "@/lib/api-client";
import type { AuthUser, LoginInput } from "@/types/auth";

export function loginRequest(input: LoginInput) {
  return apiFetch<AuthUser>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function logoutRequest() {
  return apiFetch<null>("/auth/logout", {
    method: "POST",
  });
}

export function getCurrentUser() {
  return apiFetch<AuthUser>("/auth/me");
}
