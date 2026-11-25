import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  getStoreSettingHandler,
  updateStoreSettingHandler,
} from "./store-setting.controller.js";
import { updateStoreSettingSchema } from "./store-setting.schema.js";

export const storeSettingRouter = Router();

storeSettingRouter.use(authenticateToken);

// ADMIN dan CASHIER dapat membaca identitas toko untuk tampilan POS & struk.
storeSettingRouter.get(
  "/",
  authorizeRole("ADMIN", "CASHIER"),
  getStoreSettingHandler,
);

// Hanya ADMIN yang dapat memperbarui identitas toko (alamat, telepon, header/footer struk).
storeSettingRouter.put(
  "/",
  authorizeRole("ADMIN"),
  validateRequest(updateStoreSettingSchema),
  updateStoreSettingHandler,
);
