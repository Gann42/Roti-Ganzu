import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  checkMidtransStatusHandler,
  createMidtransSnapTokenHandler,
  createSaleHandler,
  getBakeryDashboardSummaryHandler,
  getSaleByIdHandler,
  listSalesHandler,
} from "./sale.controller.js";
import { createSaleSchema } from "./sale.schema.js";

export const saleRouter = Router();

saleRouter.use(authenticateToken);

// Ringkasan dashboard GANZU BAKERY (ADMIN: seluruh toko, CASHIER: transaksi miliknya).
saleRouter.get(
  "/dashboard-summary",
  authorizeRole("ADMIN", "CASHIER"),
  getBakeryDashboardSummaryHandler,
);

// Integrasi Midtrans Snap & status untuk kasir (ADMIN & CASHIER)
saleRouter.post(
  "/midtrans/snap-token",
  authorizeRole("ADMIN", "CASHIER"),
  createMidtransSnapTokenHandler,
);
saleRouter.get(
  "/midtrans/status/:orderId",
  authorizeRole("ADMIN", "CASHIER"),
  checkMidtransStatusHandler,
);

// Daftar & detail transaksi penjualan (ADMIN: semua transaksi, CASHIER: transaksi miliknya).
saleRouter.get("/", authorizeRole("ADMIN", "CASHIER"), listSalesHandler);
saleRouter.get("/:id", authorizeRole("ADMIN", "CASHIER"), getSaleByIdHandler);

// Proses transaksi POS kasir (ADMIN & CASHIER).
saleRouter.post(
  "/",
  authorizeRole("ADMIN", "CASHIER"),
  validateRequest(createSaleSchema),
  createSaleHandler,
);
