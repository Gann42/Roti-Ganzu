import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { listUsersHandler } from "./admin.controller.js";

export const adminRouter = Router();

// Contoh penerapan RBAC: hanya ADMIN (atau role yang diizinkan) yang boleh
// mengakses pengelolaan akun. RECEPTIONIST akan mendapat 403.
adminRouter.get(
  "/users",
  authenticateToken,
  authorizeRole("ADMIN"),
  listUsersHandler,
);
