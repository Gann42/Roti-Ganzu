import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import {
  baseReportQuerySchema,
  occupancyReportQuerySchema,
  paymentReportQuerySchema,
  reservationReportQuerySchema,
  revenueReportQuerySchema,
  roomReportQuerySchema,
} from "./reports.schema.js";
import {
  exportOccupancyCsv,
  exportPaymentsCsv,
  exportReservationsCsv,
  exportRevenueCsv,
  exportRoomsCsv,
  getDashboardReport,
  getOccupancyReport,
  getPaymentsReport,
  getReservationsReport,
  getRevenueReport,
  getRoomsReport,
} from "./reports.service.js";

function sendCsv(res: Response, filename: string, csvContent: string) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${filename}"`,
  );
  return res.status(200).send(csvContent);
}

// 1. Dashboard Report
export const getDashboardReportHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = baseReportQuerySchema.parse(req.query);
    const user = requireUser(req);
    const report = await getDashboardReport(query, {
      id: user.id,
      role: user.role,
    });

    return sendSuccess(res, {
      message: "Laporan ringkasan dashboard berhasil diambil",
      data: report,
    });
  },
);

// 2. Revenue Report & Export
export const getRevenueReportHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = revenueReportQuerySchema.parse(req.query);
    const report = await getRevenueReport(query);

    return sendSuccess(res, {
      message: "Laporan pendapatan berhasil diambil",
      data: report,
    });
  },
);

export const exportRevenueCsvHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = revenueReportQuerySchema.parse(req.query);
    const csv = await exportRevenueCsv(query);
    const filename = `laporan-pendapatan-${query.startDate ?? "semua"}-${query.endDate ?? "hari-ini"}.csv`;

    return sendCsv(res, filename, csv);
  },
);

// 3. Reservations Report & Export
export const getReservationsReportHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = reservationReportQuerySchema.parse(req.query);
    const report = await getReservationsReport(query);

    return sendSuccess(res, {
      message: "Laporan reservasi berhasil diambil",
      data: report,
    });
  },
);

export const exportReservationsCsvHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = reservationReportQuerySchema.parse(req.query);
    const csv = await exportReservationsCsv(query);
    const filename = `laporan-reservasi-${query.startDate ?? "semua"}-${query.endDate ?? "hari-ini"}.csv`;

    return sendCsv(res, filename, csv);
  },
);

// 4. Occupancy Report & Export
export const getOccupancyReportHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = occupancyReportQuerySchema.parse(req.query);
    const report = await getOccupancyReport(query);

    return sendSuccess(res, {
      message: "Laporan okupansi berhasil diambil",
      data: report,
    });
  },
);

export const exportOccupancyCsvHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = occupancyReportQuerySchema.parse(req.query);
    const csv = await exportOccupancyCsv(query);
    const filename = `laporan-okupansi-${query.startDate ?? "semua"}-${query.endDate ?? "hari-ini"}.csv`;

    return sendCsv(res, filename, csv);
  },
);

// 5. Payments Report & Export
export const getPaymentsReportHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = paymentReportQuerySchema.parse(req.query);
    const report = await getPaymentsReport(query);

    return sendSuccess(res, {
      message: "Laporan pembayaran berhasil diambil",
      data: report,
    });
  },
);

export const exportPaymentsCsvHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = paymentReportQuerySchema.parse(req.query);
    const csv = await exportPaymentsCsv(query);
    const filename = `laporan-pembayaran-${query.startDate ?? "semua"}-${query.endDate ?? "hari-ini"}.csv`;

    return sendCsv(res, filename, csv);
  },
);

// 6. Rooms Report & Export
export const getRoomsReportHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = roomReportQuerySchema.parse(req.query);
    const user = requireUser(req);
    const report = await getRoomsReport(query, {
      id: user.id,
      role: user.role,
    });

    return sendSuccess(res, {
      message: "Laporan kamar berhasil diambil",
      data: report,
    });
  },
);

export const exportRoomsCsvHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = roomReportQuerySchema.parse(req.query);
    const user = requireUser(req);
    const csv = await exportRoomsCsv(query, {
      id: user.id,
      role: user.role,
    });
    const filename = `laporan-kamar-${new Date().toISOString().slice(0, 10)}.csv`;

    return sendCsv(res, filename, csv);
  },
);
