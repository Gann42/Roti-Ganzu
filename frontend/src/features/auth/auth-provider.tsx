"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { ApiClientError } from "@/lib/api-client";
import type { AuthUser, LoginInput } from "@/types/auth";
import {
  getCurrentUser,
  loginRequest,
  logoutRequest,
} from "./api/auth-api";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const refresh = useCallback(async () => {
    try {
      const currentUser = await getCurrentUser();
      setUser(currentUser);
      setStatus("authenticated");
    } catch (error) {
      // 401 berarti belum login atau sesi kedaluwarsa. Kegagalan jaringan
      // juga diperlakukan sebagai belum login agar UI tetap dapat dipakai.
      if (!(error instanceof ApiClientError) || error.status !== 401) {
        console.warn("[auth] Gagal memuat sesi pengguna.");
      }
      setUser(null);
      setStatus("unauthenticated");
    }
  }, []);

  useEffect(() => {
    let active = true;

    // Muat sesi awal setelah mount. Set state dilakukan di callback async,
    // bukan langsung di body effect, agar tidak memicu render berantai.
    getCurrentUser()
      .then((currentUser) => {
        if (!active) return;
        setUser(currentUser);
        setStatus("authenticated");
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (!(error instanceof ApiClientError) || error.status !== 401) {
          console.warn("[auth] Gagal memuat sesi pengguna.");
        }
        setUser(null);
        setStatus("unauthenticated");
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const loggedInUser = await loginRequest(input);
    setUser(loggedInUser);
    setStatus("authenticated");
    return loggedInUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutRequest();
    } finally {
      setUser(null);
      setStatus("unauthenticated");
    }
  }, []);

  const value = useMemo(
    () => ({ user, status, login, logout, refresh }),
    [user, status, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
