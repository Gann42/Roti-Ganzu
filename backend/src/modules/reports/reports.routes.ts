import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import {
  exportOccupancyCsvHandler,
  exportPaymentsCsvHandler,
  exportReservationsCsvHandler,
  exportRevenueCsvHandler,
  exportRoomsCsvHandler,
  getDashboardReportHandler,
  getOccupancyReportHandler,
  getPaymentsReportHandler,
  getReservationsReportHandler,
  getRevenueReportHandler,
  getRoomsReportHandler,
} from "./reports.controller.js";

export const reportsRouter = Router();

// Seluruh endpoint laporan mewajibkan autentikasi JWT
reportsRouter.use(authenticateToken);

// 1. Dashboard summary report (Admin & Resepsionis)
reportsRouter.get(
  "/dashboard",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getDashboardReportHandler,
);

// 2. Revenue report & export (Khusus ADMIN)
reportsRouter.get("/revenue", authorizeRole("ADMIN"), getRevenueReportHandler);
reportsRouter.get(
  "/revenue/export",
  authorizeRole("ADMIN"),
  exportRevenueCsvHandler,
);

// 3. Reservations report & export (Admin & Resepsionis)
reportsRouter.get(
  "/reservations",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getReservationsReportHandler,
);
reportsRouter.get(
  "/reservations/export",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  exportReservationsCsvHandler,
);

// 4. Occupancy report & export (Admin & Resepsionis)
reportsRouter.get(
  "/occupancy",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getOccupancyReportHandler,
);
reportsRouter.get(
  "/occupancy/export",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  exportOccupancyCsvHandler,
);

// 5. Payments report & export (Khusus ADMIN)
reportsRouter.get("/payments", authorizeRole("ADMIN"), getPaymentsReportHandler);
reportsRouter.get(
  "/payments/export",
  authorizeRole("ADMIN"),
  exportPaymentsCsvHandler,
);

// 6. Rooms report & export (Admin & Resepsionis)
reportsRouter.get(
  "/rooms",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getRoomsReportHandler,
);
reportsRouter.get(
  "/rooms/export",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  exportRoomsCsvHandler,
);
