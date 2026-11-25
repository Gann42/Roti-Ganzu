import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { listActivityLogsHandler } from "./activity-log.controller.js";

export const activityLogRouter = Router();

activityLogRouter.use(authenticateToken);

// Audit log hanya untuk ADMIN sesuai matriks hak akses PRD.
activityLogRouter.get(
  "/",
  authorizeRole("ADMIN"),
  listActivityLogsHandler,
);
