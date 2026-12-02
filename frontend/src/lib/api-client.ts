import { siteConfig } from "@/config/site";
import type { ApiResponse, ApiSuccess } from "@/types/api";

export class ApiClientError extends Error {
  readonly status: number;
  readonly payload?: unknown;

  constructor(status: number, message: string, payload?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.payload = payload;
  }
}

export interface ApiResult<T, M = Record<string, unknown>> {
  data: T;
  meta?: M;
}

function isLocalDevHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === "localhost" || lower === "127.0.0.1";
}

/**
 * Menentukan base URL API dari browser.
 *
 * Pada Vercel Services (single project same-origin), atur NEXT_PUBLIC_API_URL="/api/v1".
 * Fallback `:4000` hanya berlaku saat diakses lewat host pengembangan lokal (`localhost` / `127.0.0.1`).
 */
export function resolveApiBaseUrl() {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();

  if (configured) {
    return configured.replace(/\/+$/, "");
  }

  if (typeof window !== "undefined") {
    if (isLocalDevHostname(window.location.hostname)) {
      return `${window.location.protocol}//${window.location.hostname}:4000/api/v1`;
    }

    return "/api/v1";
  }

  if (siteConfig.apiBaseUrl) {
    return siteConfig.apiBaseUrl;
  }

  return "/api/v1";
}

/**
 * Mengubah path aset lokal backend (misalnya `/uploads/products/...`) menjadi URL
 * penuh terhadap origin API yang sama, sambil mempertahankan aset statis
 * frontend (`/products/...`), URL http(s), dan data URL apa adanya.
 */
export function resolveAssetUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (/^(https?:\/\/|data:)/i.test(trimmed)) {
    return trimmed;
  }

  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  if (normalizedPath.startsWith("/products/")) {
    return normalizedPath;
  }

  try {
    const base = resolveApiBaseUrl().replace(/\/api(\/v\d+)?$/i, "");
    return `${base}${normalizedPath}`;
  } catch {
    return null;
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
): Promise<ApiSuccess<T>> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");

  if (init.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${resolveApiBaseUrl()}${path}`, {
    ...init,
    headers,
    cache: init.cache ?? "no-store",
    // Cookie sesi HttpOnly hanya dikirim bila request menyertakan kredensial.
    credentials: init.credentials ?? "include",
  });

  const payload = (await response.json().catch(() => null)) as
    | ApiResponse<T>
    | null;

  if (!response.ok || !payload || payload.success !== true) {
    throw new ApiClientError(
      response.status,
      payload && payload.success === false
        ? payload.message
        : "Request ke API gagal",
      payload,
    );
  }

  return payload;
}

/**
 * Klien fetch tipis untuk REST API GANZU BAKERY POS.
 * Modul fitur dapat memakai fungsi ini agar format error tetap konsisten.
 */
export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const payload = await requestJson<T>(path, init);
  return payload.data;
}

/**
 * Sama seperti apiFetch, tetapi ikut mengembalikan `meta` untuk endpoint
 * berhalaman (pagination, statistik, dan daftar filter).
 */
export async function apiFetchResult<T, M = Record<string, unknown>>(
  path: string,
  init: RequestInit = {},
): Promise<ApiResult<T, M>> {
  const payload = await requestJson<T>(path, init);

  return {
    data: payload.data,
    meta: payload.meta as M | undefined,
  };
}
