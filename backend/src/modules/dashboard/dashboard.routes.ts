import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { getDashboardHandler } from "./dashboard.controller.js";

export const dashboardRouter = Router();

dashboardRouter.use(authenticateToken);

// Admin dan Resepsionis memperoleh statistik operasional. Nominal pendapatan
// dan audit aktivitas hanya ditambahkan pada respons untuk ADMIN.
dashboardRouter.get(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getDashboardHandler,
);
