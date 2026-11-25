import type { RequestHandler } from "express";

import type { AllowedRole, UserRole } from "../types/auth.js";
import { ApiError } from "../utils/api-error.js";

function normalizeAllowedRole(role: AllowedRole): UserRole {
  return role === "ADMIN" ? "ADMIN" : "CASHIER";
}

/**
 * Membatasi endpoint pada role tertentu (ADMIN dan/atau CASHIER).
 * ADMIN selalu diizinkan karena memiliki akses penuh. Bila daftar role
 * kosong, hanya ADMIN yang dapat mengakses endpoint.
 */
export function authorizeRole(...allowedRoles: AllowedRole[]): RequestHandler {
  const normalizedAllowed = allowedRoles.map(normalizeAllowedRole);

  return (req, _res, next) => {
    if (!req.user) {
      next(ApiError.unauthorized());
      return;
    }

    if (
      req.user.role === "ADMIN" ||
      normalizedAllowed.includes(req.user.role)
    ) {
      next();
      return;
    }

    next(
      ApiError.forbidden(
        "Anda tidak memiliki izin untuk mengakses resource ini.",
      ),
    );
  };
}
