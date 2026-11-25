import type { Request } from "express";

import type { AuthUser } from "../types/auth.js";
import { ApiError } from "./api-error.js";

/**
 * Mengambil pengguna terautentikasi dari request. Route yang memakai helper
 * ini selalu berada di belakang authenticateToken, tetapi pemeriksaan tetap
 * dilakukan agar service tidak pernah menerima actorId yang kosong.
 */
export function requireUser(req: Request): AuthUser {
  if (!req.user) {
    throw ApiError.unauthorized();
  }
//
  return req.user;
}
