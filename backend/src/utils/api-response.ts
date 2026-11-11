import type { Response } from "express";

type ResponseMeta = Record<string, unknown>;

interface SuccessOptions<T> {
  data: T;
  message?: string;
  status?: number;
  meta?: ResponseMeta;
}

export function sendSuccess<T>(
  res: Response,
  { data, message = "OK", status = 200, meta }: SuccessOptions<T>,
) {
  return res.status(status).json({
    success: true,
    message,
    data,
    ...(meta ? { meta } : {}),
  });
}
