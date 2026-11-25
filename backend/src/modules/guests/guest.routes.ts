import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import {
  createGuestHandler,
  deleteGuestHandler,
  getGuestHandler,
  listGuestsHandler,
  updateGuestHandler,
} from "./guest.controller.js";

export const guestRouter = Router();

guestRouter.use(authenticateToken);

// Sesuai matriks hak akses PRD, Admin dan Resepsionis dapat mengelola data
// tamu. Penghapusan tetap ditolak bila tamu memiliki riwayat reservasi.
guestRouter.get("/", authorizeRole("ADMIN", "RECEPTIONIST"), listGuestsHandler);
guestRouter.get(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getGuestHandler,
);
guestRouter.post("/", authorizeRole("ADMIN", "RECEPTIONIST"), createGuestHandler);
guestRouter.put(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  updateGuestHandler,
);
guestRouter.delete(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  deleteGuestHandler,
);
