import type { RequestHandler } from "express";
import type { ZodType } from "zod";

/**
 * Memvalidasi body request dengan schema Zod.
 * Body diganti dengan hasil parse agar transformasi (misalnya normalisasi
 * email menjadi lowercase) ikut dipakai oleh controller.
 */
export function validateRequest<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(result.error);
      return;
    }

    req.body = result.data;
    next();
  };
}
