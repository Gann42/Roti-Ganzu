import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  createProductionHandler,
  getProductionByIdHandler,
  listProductionsHandler,
  previewProductionHandler,
} from "./production.controller.js";
import { createProductionSchema } from "./production.schema.js";

export const productionRouter = Router();

// Seluruh modul pencatatan produksi, simulasi biaya HPP, & riwayat produksi khusus ADMIN.
// Tidak ada endpoint DELETE agar snapshot produksi bersifat immutable.
productionRouter.use(authenticateToken, authorizeRole("ADMIN"));

productionRouter.get("/preview", previewProductionHandler);
productionRouter.get("/", listProductionsHandler);
productionRouter.get("/:id", getProductionByIdHandler);

productionRouter.post(
  "/",
  validateRequest(createProductionSchema),
  createProductionHandler,
);
