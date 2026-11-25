import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import { listBakeryActivityLogsQuerySchema } from "./bakery-activity-log.schema.js";
import {
  getBakeryActivityLogById,
  getBakeryActivityLogFilters,
  listBakeryActivityLogs,
} from "./bakery-activity-log.service.js";

function getIdParam(req: Request): string {
  const val = req.params.id;
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export const listBakeryActivityLogsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const query = listBakeryActivityLogsQuerySchema.parse(req.query);
    const result = await listBakeryActivityLogs(query, actor.id, actor.role);

    return sendSuccess(res, {
      message: "Log aktivitas GANZU BAKERY berhasil diambil",
      data: result.logs,
      meta: result.meta,
    });
  },
);

export const getBakeryActivityLogFiltersHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const filters = await getBakeryActivityLogFilters(actor.id, actor.role);

    return sendSuccess(res, {
      message: "Opsi filter log aktivitas berhasil diambil",
      data: filters,
    });
  },
);

export const getBakeryActivityLogByIdHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const log = await getBakeryActivityLogById(
      getIdParam(req),
      actor.id,
      actor.role,
    );

    return sendSuccess(res, {
      message: "Detail log aktivitas berhasil diambil",
      data: log,
    });
  },
);
