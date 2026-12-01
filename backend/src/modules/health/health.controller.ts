import type { Request, Response } from "express";
import { getActiveBakeryDbTarget } from "../../lib/bakery-prisma.js";
import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { getApiStatus, getDatabaseStatus } from "./health.service.js";

export function healthCheck(_req: Request, res: Response) {
  return sendSuccess(res, {
    message: "API GANZU BAKERY POS berjalan",
    data: getApiStatus(),
  });
}

export const databaseHealthCheck = asyncHandler(
  async (_req: Request, res: Response) => {
    try {
      const data = await getDatabaseStatus();
      sendSuccess(res, {
        message: "Koneksi database tersedia",
        data,
      });
    } catch (error) {
      console.error("[health] Pemeriksaan database gagal:", error);
      res.status(503).json({
        success: false,
        message: "Database tidak dapat diakses",
        data: {
          status: "down",
          databaseMode: "ganzu-bakery",
          bakeryDbTarget: getActiveBakeryDbTarget(),
          timestamp: new Date().toISOString(),
        },
      });
    }
  },
);
