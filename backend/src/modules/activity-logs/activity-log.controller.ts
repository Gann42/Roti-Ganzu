import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { listActivityLogsQuerySchema } from "./activity-log.schema.js";
import { listActivityLogs } from "./activity-log.service.js";

export const listActivityLogsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listActivityLogsQuerySchema.parse(req.query);
    const { logs, meta } = await listActivityLogs(query);

    return sendSuccess(res, {
      message: "Daftar aktivitas berhasil diambil",
      data: logs,
      meta,
    });
  },
);
