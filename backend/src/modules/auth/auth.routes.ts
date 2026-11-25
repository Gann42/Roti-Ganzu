import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import {
  createRateLimiter,
  extractClientIp,
} from "../../middlewares/rate-limit.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  loginHandler,
  logoutHandler,
  meHandler,
} from "./auth.controller.js";
import { loginSchema } from "./auth.schema.js";

export const authRouter = Router();

// Batasi percobaan login gagal per pasangan (IP + email) agar brute-force per akun cepat diblokir
// tanpa mengunci kasir lain pada Wi-Fi toko yang sama atau pengguna sah yang berhasil login.
const loginAccountLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 10, // Maksimal 10 percobaan gagal per IP + email per 15 menit
  skipSuccessfulRequests: true,
  keyGenerator: (req) => {
    const ip = extractClientIp(req);
    const body = req.body as { email?: unknown } | undefined;
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    return `login:${ip}:${email || "unknown"}`;
  },
  message:
    "Terlalu banyak percobaan login gagal untuk akun ini. Silakan coba 15 menit lagi.",
});

// Batas proteksi tingkat IP untuk mencegah password-spraying lintas banyak akun dari satu IP.
const loginIpLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 menit
  max: 60, // Maksimal 60 percobaan gagal per IP per 15 menit
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `login-ip:${extractClientIp(req)}`,
  message:
    "Terlalu banyak percobaan login gagal dari jaringan Anda. Silakan coba 15 menit lagi.",
});

authRouter.post(
  "/login",
  loginIpLimiter,
  loginAccountLimiter,
  validateRequest(loginSchema),
  loginHandler,
);
authRouter.post("/logout", logoutHandler);
authRouter.get("/me", authenticateToken, meHandler);
