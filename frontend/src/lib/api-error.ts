import { ApiClientError } from "@/lib/api-client";
import type { ApiFailure } from "@/types/api";

interface ValidationIssue {
  path?: string;
  message?: string;
}

/**
 * Mengubah error API menjadi pesan yang aman ditampilkan.
 * Error validasi 422 digabung agar pengguna melihat semua masalah sekaligus.
 */
export function getApiErrorMessage(
  error: unknown,
  fallback = "Terjadi kesalahan. Silakan coba lagi.",
) {
  if (!(error instanceof ApiClientError)) {
    return fallback;
  }

  const payload = error.payload as ApiFailure | undefined;
  const issues = payload?.errors;

  if (error.status === 422 && Array.isArray(issues)) {
    const messages = issues.flatMap((issue) => {
      if (!issue || typeof issue !== "object") {
        return [];
      }

      const message = (issue as ValidationIssue).message;
      return typeof message === "string" ? [message] : [];
    });

    if (messages.length > 0) {
      return messages.join(" ");
    }
  }

  if (error.status === 403) {
    return error.message || "Anda tidak memiliki izin untuk tindakan ini.";
  }

  return error.message || fallback;
}
