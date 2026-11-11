import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { createReservationHandler } from "./reservation.controller.js";

export const reservationRouter = Router();

// Reservasi hanya dapat dibuat oleh pengguna yang login. Pembuatnya diambil
// dari token, sehingga body tidak dapat menentukan createdBy sendiri.
reservationRouter.post(
  "/",
  authenticateToken,
  authorizeRole("ADMIN", "RECEPTIONIST"),
  createReservationHandler,
);
