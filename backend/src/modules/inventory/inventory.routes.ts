import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  listInventoryProductsHandler,
  listStockMovementsHandler,
  stockAdjustmentHandler,
  stockInHandler,
  stockOutHandler,
  stockWasteHandler,
  updateMinStockHandler,
} from "./inventory.controller.js";
import {
  stockAdjustmentSchema,
  stockInSchema,
  stockOutSchema,
  stockWasteSchema,
  updateMinStockSchema,
} from "./inventory.schema.js";

export const inventoryRouter = Router();

inventoryRouter.use(authenticateToken);

// ADMIN dan CASHIER dapat melihat status stok, peringatan stok minimum, dan riwayat mutasi.
inventoryRouter.get(
  "/overview",
  authorizeRole("ADMIN", "CASHIER"),
  listInventoryProductsHandler,
);
inventoryRouter.get(
  "/movements",
  authorizeRole("ADMIN", "CASHIER"),
  listStockMovementsHandler,
);

// Seluruh operasi perubahan stok & batas minimum khusus ADMIN GANZU BAKERY.
inventoryRouter.post(
  "/in",
  authorizeRole("ADMIN"),
  validateRequest(stockInSchema),
  stockInHandler,
);
inventoryRouter.post(
  "/out",
  authorizeRole("ADMIN"),
  validateRequest(stockOutSchema),
  stockOutHandler,
);
inventoryRouter.post(
  "/adjustment",
  authorizeRole("ADMIN"),
  validateRequest(stockAdjustmentSchema),
  stockAdjustmentHandler,
);
inventoryRouter.post(
  "/waste",
  authorizeRole("ADMIN"),
  validateRequest(stockWasteSchema),
  stockWasteHandler,
);
inventoryRouter.patch(
  "/products/:productId/min-stock",
  authorizeRole("ADMIN"),
  validateRequest(updateMinStockSchema),
  updateMinStockHandler,
);
