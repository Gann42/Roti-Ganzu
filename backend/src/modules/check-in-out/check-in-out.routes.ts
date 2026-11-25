import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import {
  addAdditionalChargesHandler,
  getCheckInDetailHandler,
  getCheckOutSummaryHandler,
  listCheckInHandler,
  listCheckOutHandler,
  processCheckInHandler,
  processCheckOutHandler,
} from "./check-in-out.controller.js";

export const checkInRouter = Router();
export const checkOutRouter = Router();

// Check-in routes
checkInRouter.use(authenticateToken);
checkInRouter.get(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  listCheckInHandler,
);
checkInRouter.get(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getCheckInDetailHandler,
);
checkInRouter.post(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  processCheckInHandler,
);
checkInRouter.post(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  processCheckInHandler,
);

// Check-out routes
checkOutRouter.use(authenticateToken);
checkOutRouter.get(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  listCheckOutHandler,
);
checkOutRouter.get(
  "/:id/summary",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getCheckOutSummaryHandler,
);
checkOutRouter.post(
  "/:id/charges",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  addAdditionalChargesHandler,
);
checkOutRouter.post(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  processCheckOutHandler,
);
checkOutRouter.post(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  processCheckOutHandler,
);
