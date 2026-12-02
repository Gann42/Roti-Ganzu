import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import {
  bakeryExportCsvQuerySchema,
  bakeryProductionCostingQuerySchema,
  bakerySalesReportQuerySchema,
} from "./bakery-reports.schema.js";
import {
  buildBakeryReportCsv,
  getBakerySalesReport,
} from "./bakery-reports.service.js";
import { getProductionCostingReport } from "./production-costing.service.js";

export const getBakerySalesReportHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const query = bakerySalesReportQuerySchema.parse(req.query);
    const report = await getBakerySalesReport(query, actor.id, actor.role);

    return sendSuccess(res, {
      message: "Laporan penjualan GANZU BAKERY berhasil diambil",
      data: report,
    });
  },
);

export const getBakeryProductionCostingHandler = asyncHandler(
  async (req: Request, res: Response) => {
    requireUser(req);
    const query = bakeryProductionCostingQuerySchema.parse(req.query);
    const report = await getProductionCostingReport(query);

    return sendSuccess(res, {
      message: "Laporan biaya produksi & HPP aktual GANZU BAKERY berhasil diambil",
      data: report,
    });
  },
);

export const exportBakeryReportCsvHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const query = bakeryExportCsvQuerySchema.parse(req.query);
    const { fileName, csv } = await buildBakeryReportCsv(
      query,
      actor.id,
      actor.role,
    );

    res.status(200);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${fileName}"`,
    );
    res.setHeader("Cache-Control", "no-store");

    // Stream CSV dalam potongan 64 KB agar ekspor besar tidak membebani buffer response serverless Vercel (batas 4,5 MB non-stream).
    const csvBuffer = Buffer.from(csv, "utf8");
    const CHUNK_BYTES = 64 * 1024;
    async function* generateCsvChunks() {
      for (let offset = 0; offset < csvBuffer.length; offset += CHUNK_BYTES) {
        yield csvBuffer.subarray(offset, offset + CHUNK_BYTES);
      }
    }

    await pipeline(Readable.from(generateCsvChunks()), res);
  },
);
