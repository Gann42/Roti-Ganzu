import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  createPurchaseHandler,
  getPurchaseByIdHandler,
  getPurchaseSummaryHandler,
  listPurchasesHandler,
  receivePurchaseGoodsHandler,
  recordPurchasePaymentHandler,
  updatePurchaseHandler,
  updatePurchaseStatusHandler,
} from "./purchase.controller.js";
import {
  createPurchaseSchema,
  receivePurchaseSchema,
  recordPurchasePaymentSchema,
  updatePurchaseSchema,
  updatePurchaseStatusSchema,
} from "./purchase.schema.js";

export const purchaseRouter = Router();

// Seluruh modul pembelian, penerimaan barang, dan pembayaran supplier khusus ADMIN.
purchaseRouter.use(authenticateToken, authorizeRole("ADMIN"));

purchaseRouter.get("/summary", getPurchaseSummaryHandler);
purchaseRouter.get("/", listPurchasesHandler);
purchaseRouter.get("/:id", getPurchaseByIdHandler);

purchaseRouter.post(
  "/",
  validateRequest(createPurchaseSchema),
  createPurchaseHandler,
);

purchaseRouter.put(
  "/:id",
  validateRequest(updatePurchaseSchema),
  updatePurchaseHandler,
);

purchaseRouter.patch(
  "/:id/status",
  validateRequest(updatePurchaseStatusSchema),
  updatePurchaseStatusHandler,
);

purchaseRouter.post(
  "/:id/receive",
  validateRequest(receivePurchaseSchema),
  receivePurchaseGoodsHandler,
);

purchaseRouter.post(
  "/:id/payments",
  validateRequest(recordPurchasePaymentSchema),
  recordPurchasePaymentHandler,
);
