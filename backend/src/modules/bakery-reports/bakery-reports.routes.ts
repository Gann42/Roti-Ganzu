import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import {
  exportBakeryReportCsvHandler,
  getBakeryProductionCostingHandler,
  getBakerySalesReportHandler,
} from "./bakery-reports.controller.js";

export const bakeryReportsRouter = Router();

bakeryReportsRouter.use(authenticateToken);

// ADMIN: omzet penuh, HPP, laba kotor, margin & ekspor CSV lengkap.
// CASHIER: hanya transaksi sendiri tanpa harga modal, HPP, laba kotor, maupun margin.
bakeryReportsRouter.get(
  "/sales",
  authorizeRole("ADMIN", "CASHIER"),
  getBakerySalesReportHandler,
);
bakeryReportsRouter.get(
  "/production-costing",
  authorizeRole("ADMIN"),
  getBakeryProductionCostingHandler,
);
bakeryReportsRouter.get(
  "/export",
  authorizeRole("ADMIN", "CASHIER"),
  exportBakeryReportCsvHandler,
);
