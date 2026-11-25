import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import {
  createPaymentHandler,
  deletePaymentHandler,
  getPaymentHandler,
  listPaymentsHandler,
  updatePaymentStatusHandler,
} from "./payment.controller.js";

export const paymentRouter = Router();

// Seluruh endpoint pembayaran memerlukan token autentikasi yang valid
paymentRouter.use(authenticateToken);

// Admin dan Resepsionis dapat melihat daftar pembayaran
paymentRouter.get(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  listPaymentsHandler,
);

// Admin dan Resepsionis dapat melihat detail pembayaran
paymentRouter.get(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getPaymentHandler,
);

// Admin dan Resepsionis dapat mencatat pembayaran (deposit atau pelunasan)
paymentRouter.post(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  createPaymentHandler,
);

// Admin dan Resepsionis dapat mengubah status pembayaran (void SUCCESS dibatasi khusus Admin di level service)
paymentRouter.patch(
  "/:id/status",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  updatePaymentStatusHandler,
);

// Penghapusan data pembayaran hanya diizinkan untuk Admin dan dilindungi integritas (tidak boleh status SUCCESS)
paymentRouter.delete(
  "/:id",
  authorizeRole("ADMIN"),
  deletePaymentHandler,
);

