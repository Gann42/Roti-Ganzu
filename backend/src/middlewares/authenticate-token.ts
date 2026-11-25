import type { Request, RequestHandler } from "express";

import { AUTH_COOKIE_NAME } from "../modules/auth/auth.cookies.js";
import { findActiveUserById } from "../modules/auth/auth.service.js";
import { verifyAccessToken } from "../modules/auth/auth.tokens.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";

/**
 * Token diambil dari cookie HttpOnly (`ganzu_bakery_session`) atau header
 * `Authorization: Bearer <token>` (klien API).
 */
function extractToken(req: Request): string | null {
  const cookieToken: unknown = req.cookies?.[AUTH_COOKIE_NAME];

  if (typeof cookieToken === "string" && cookieToken.length > 0) {
    return cookieToken;
  }

  const authorization = req.headers.authorization;

  if (authorization?.startsWith("Bearer ")) {
    const bearerToken = authorization.slice("Bearer ".length).trim();

    if (bearerToken) {
      return bearerToken;
    }
  }

  return null;
}

export const authenticateToken: RequestHandler = asyncHandler(
  async (req, _res, next) => {
    const token = extractToken(req);

    if (!token) {
      throw ApiError.unauthorized(
        "Token autentikasi tidak ditemukan. Silakan login terlebih dahulu.",
      );
    }

    let payload;

    try {
      payload = verifyAccessToken(token);
    } catch {
      // Jangan teruskan detail error jsonwebtoken ke client karena dapat
      // membocorkan informasi internal. Semua kegagalan dianggap 401.
      throw ApiError.unauthorized(
        "Token tidak valid atau sudah kedaluwarsa. Silakan login kembali.",
      );
    }

    const user = await findActiveUserById(payload.sub);

    if (!user) {
      throw ApiError.unauthorized(
        "Sesi pengguna tidak valid atau akun tidak aktif. Silakan login kembali.",
      );
    }

    req.user = user;
    next();
  },
);
