import type { Request, RequestHandler } from "express";

import { env } from "../config/env.js";
import { ApiError } from "../utils/api-error.js";

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  message?: string;
  keyGenerator?: (req: Request) => string;
  /**
   * Jika true, hanya respons gagal (HTTP status >= 400) yang dihitung ke kuota limit,
   * sehingga pengguna sah yang berhasil login tidak terkunci secara tidak sengaja.
   */
  skipSuccessfulRequests?: boolean;
}

export function extractClientIp(req: Request): string {
  // req.ip sudah diselesaikan Express secara aman berdasarkan jumlah hop `trust proxy`
  // (bukan membaca header X-Forwarded-For mentah yang dapat di-spoof klien).
  const raw = req.ip || req.socket.remoteAddress || "127.0.0.1";
  return raw.startsWith("::ffff:") ? raw.slice("::ffff:".length) : raw;
}

export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  const {
    windowMs,
    max,
    message = "Terlalu banyak permintaan. Silakan coba beberapa saat lagi.",
    keyGenerator = extractClientIp,
    skipSuccessfulRequests = false,
  } = options;

  const requests = new Map<string, { count: number; resetTime: number }>();

  // Membersihkan entri yang masa reset-nya telah lewat secara berkala
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, value] of requests.entries()) {
      if (now > value.resetTime) {
        requests.delete(key);
      }
    }
  }, windowMs);
  cleanupTimer.unref();

  return (req, res, next) => {
    if (env.NODE_ENV === "test") {
      return next();
    }

    const key = keyGenerator(req);
    const now = Date.now();
    const existing = requests.get(key);
    const entry =
      !existing || now > existing.resetTime
        ? { count: 0, resetTime: now + windowMs }
        : existing;

    if (!existing || now > existing.resetTime) {
      requests.set(key, entry);
    }

    const remainingBefore = Math.max(0, max - entry.count);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((entry.resetTime - now) / 1000),
    );

    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetTime / 1000)));

    if (entry.count >= max) {
      res.setHeader("X-RateLimit-Remaining", "0");
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return next(ApiError.tooManyRequests(message));
    }

    if (skipSuccessfulRequests) {
      res.setHeader("X-RateLimit-Remaining", String(remainingBefore));
      res.once("finish", () => {
        if (res.statusCode >= 400) {
          const current = requests.get(key);
          const finishedAt = Date.now();
          if (!current || finishedAt > current.resetTime) {
            requests.set(key, { count: 1, resetTime: finishedAt + windowMs });
          } else {
            current.count += 1;
          }
        }
      });
      return next();
    }

    entry.count += 1;
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, max - entry.count)));
    return next();
  };
}
