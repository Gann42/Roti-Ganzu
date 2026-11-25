import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import {
  getBakeryActivityLogByIdHandler,
  getBakeryActivityLogFiltersHandler,
  listBakeryActivityLogsHandler,
} from "./bakery-activity-log.controller.js";

export const bakeryActivityLogRouter = Router();

bakeryActivityLogRouter.use(authenticateToken);

// Hanya endpoint baca (read-only): log aktivitas tidak dapat diubah atau dihapus.
// ADMIN melihat seluruh log; CASHIER hanya melihat log operasional miliknya sendiri.
bakeryActivityLogRouter.get(
  "/filters",
  authorizeRole("ADMIN", "CASHIER"),
  getBakeryActivityLogFiltersHandler,
);
bakeryActivityLogRouter.get(
  "/",
  authorizeRole("ADMIN", "CASHIER"),
  listBakeryActivityLogsHandler,
);
bakeryActivityLogRouter.get(
  "/:id",
  authorizeRole("ADMIN", "CASHIER"),
  getBakeryActivityLogByIdHandler,
);
