import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import { dashboardQuerySchema } from "./dashboard.schema.js";
import { getDashboard } from "./dashboard.service.js";

export const getDashboardHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = dashboardQuerySchema.parse(req.query);
    const user = requireUser(req);
    const dashboard = await getDashboard(query, {
      id: user.id,
      role: user.role,
    });

    return sendSuccess(res, {
      message: "Ringkasan dashboard berhasil diambil",
      data: dashboard,
    });
  },
);
