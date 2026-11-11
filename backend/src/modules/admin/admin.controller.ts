import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { listUsers } from "./admin.service.js";

export const listUsersHandler = asyncHandler(
  async (_req: Request, res: Response) => {
    const users = await listUsers();

    return sendSuccess(res, {
      message: "Daftar pengguna berhasil diambil",
      data: users,
      meta: { total: users.length },
    });
  },
);
