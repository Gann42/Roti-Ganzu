import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import {
  createInvoiceHandler,
  getInvoiceHandler,
  listInvoicesHandler,
} from "./invoice.controller.js";

export const invoiceRouter = Router();

invoiceRouter.use(authenticateToken);

invoiceRouter.get(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  listInvoicesHandler,
);

invoiceRouter.get(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getInvoiceHandler,
);

invoiceRouter.post(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  createInvoiceHandler,
);

