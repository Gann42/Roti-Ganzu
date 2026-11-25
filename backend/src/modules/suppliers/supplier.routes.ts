import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  createSupplierHandler,
  deleteSupplierHandler,
  getSupplierByIdHandler,
  listSuppliersHandler,
  updateSupplierHandler,
  updateSupplierStatusHandler,
} from "./supplier.controller.js";
import {
  createSupplierSchema,
  updateSupplierSchema,
  updateSupplierStatusSchema,
} from "./supplier.schema.js";

export const supplierRouter = Router();

// Seluruh manajemen supplier khusus ADMIN GANZU BAKERY (Kasir mendapat 403).
supplierRouter.use(authenticateToken, authorizeRole("ADMIN"));

supplierRouter.get("/", listSuppliersHandler);
supplierRouter.get("/:id", getSupplierByIdHandler);
supplierRouter.post(
  "/",
  validateRequest(createSupplierSchema),
  createSupplierHandler,
);
supplierRouter.put(
  "/:id",
  validateRequest(updateSupplierSchema),
  updateSupplierHandler,
);
supplierRouter.patch(
  "/:id/status",
  validateRequest(updateSupplierStatusSchema),
  updateSupplierStatusHandler,
);
supplierRouter.delete("/:id", deleteSupplierHandler);
