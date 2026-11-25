import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import {
  createReservationHandler,
  deleteReservationHandler,
  getReservationHandler,
  listReservationsHandler,
  updateReservationHandler,
  updateReservationStatusHandler,
} from "./reservation.controller.js";
import {
  getCheckOutSummaryHandler,
  processCheckInHandler,
  processCheckOutHandler,
} from "../check-in-out/check-in-out.controller.js";

export const reservationRouter = Router();

// Seluruh endpoint reservasi memerlukan pengguna terautentikasi.
reservationRouter.use(authenticateToken);

// Admin dan Resepsionis dapat melihat daftar dan detail reservasi
reservationRouter.get(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  listReservationsHandler,
);

reservationRouter.get(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getReservationHandler,
);

// Admin dan Resepsionis dapat membuat reservasi
reservationRouter.post(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  createReservationHandler,
);

// Admin dan Resepsionis dapat memperbarui reservasi
reservationRouter.put(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  updateReservationHandler,
);

// Admin dan Resepsionis dapat memperbarui status reservasi
reservationRouter.patch(
  "/:id/status",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  updateReservationStatusHandler,
);

// Check-in & Check-out actions
reservationRouter.post(
  "/:id/check-in",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  processCheckInHandler,
);

reservationRouter.get(
  "/:id/check-out-summary",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getCheckOutSummaryHandler,
);

reservationRouter.post(
  "/:id/check-out",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  processCheckOutHandler,
);

// Sesuai aturan bisnis, penghapusan permanen hanya diizinkan untuk Admin
// dengan proteksi integritas: hanya status PENDING tanpa catatan pembayaran atau tagihan.
reservationRouter.delete(
  "/:id",
  authorizeRole("ADMIN"),
  deleteReservationHandler,
);
