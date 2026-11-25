import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import type { UpdateStoreSettingInput } from "./store-setting.schema.js";
import { getStoreSetting, updateStoreSetting } from "./store-setting.service.js";

export const getStoreSettingHandler = asyncHandler(
  async (_req: Request, res: Response) => {
    const setting = await getStoreSetting();

    return sendSuccess(res, {
      message: "Identitas toko berhasil diambil",
      data: setting,
    });
  },
);

export const updateStoreSettingHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as UpdateStoreSettingInput;
    const updated = await updateStoreSetting(input, actor.id);

    return sendSuccess(res, {
      message: "Identitas toko & struk berhasil diperbarui",
      data: updated,
    });
  },
);
