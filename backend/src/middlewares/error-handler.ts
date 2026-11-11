import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { ApiError } from "../utils/api-error.js";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  _next,
) => {
  if (error instanceof ZodError) {
    res.status(422).json({
      success: false,
      message: "Validasi request gagal",
      errors: error.issues.map((issue) => ({
        path: issue.path.join(".") || "body",
        message: issue.message,
      })),
    });
    return;
  }

  if (error instanceof ApiError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.details ? { errors: error.details } : {}),
    });
    return;
  }

  console.error("[error]", error);

  res.status(500).json({
    success: false,
    message:
      env.NODE_ENV === "production"
        ? "Terjadi kesalahan pada server"
        : error instanceof Error
          ? error.message
          : "Terjadi kesalahan pada server",
  });
};
