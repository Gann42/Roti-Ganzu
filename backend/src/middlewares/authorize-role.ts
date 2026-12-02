import type { RequestHandler } from "express";

import type { UserRole } from "../types/auth.js";
import { ApiError } from "../utils/api-error.js";

/**
 * Membatasi endpoint pada role tertentu (ADMIN dan/atau CASHIER).
 * ADMIN selalu diizinkan karena memiliki akses penuh. Bila daftar role
 * kosong, hanya ADMIN yang dapat mengakses endpoint.
 */
export function authorizeRole(...allowedRoles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(ApiError.unauthorized());
      return;
    }

    if (
      req.user.role === "ADMIN" ||
      allowedRoles.includes(req.user.role)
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
