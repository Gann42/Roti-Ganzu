import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import {
  addAdditionalChargesSchema,
  checkInSchema,
  checkOutSchema,
  listCheckInQuerySchema,
  listCheckOutQuerySchema,
} from "./check-in-out.schema.js";
import {
  addAdditionalCharges,
  getCheckInDetail,
  getCheckOutSummary,
  listCheckInQueue,
  listCheckOutQueue,
  processCheckIn,
  processCheckOut,
} from "./check-in-out.service.js";

function routeId(req: Request) {
  const id = req.params.id || req.body?.reservationId;
  return typeof id === "string" ? id : "";
}

export const listCheckInHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listCheckInQuerySchema.parse(req.query);
    const { reservations, meta } = await listCheckInQueue(query);

    return sendSuccess(res, {
      message: "Daftar antrean check-in berhasil diambil",
      data: reservations,
      meta,
    });
  },
);

export const getCheckInDetailHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const detail = await getCheckInDetail(routeId(req));

    return sendSuccess(res, {
      message: "Detail reservasi untuk check-in berhasil diambil",
      data: detail,
    });
  },
);

export const listCheckOutHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listCheckOutQuerySchema.parse(req.query);
    const { reservations, meta } = await listCheckOutQueue(query);

    return sendSuccess(res, {
      message: "Daftar antrean check-out (tamu in-house) berhasil diambil",
      data: reservations,
      meta,
    });
  },
);

export const getCheckOutSummaryHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const summary = await getCheckOutSummary(routeId(req));

    return sendSuccess(res, {
      message: "Ringkasan tagihan check-out berhasil diambil",
      data: summary,
    });
  },
);

export const addAdditionalChargesHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const input = addAdditionalChargesSchema.parse(req.body ?? {});
    const result = await addAdditionalCharges(routeId(req), input, user);

    return sendSuccess(res, {
      message: `Biaya tambahan berhasil ditambahkan. Total tagihan saat ini Rp${result.summary.totalAmount.toString()}.`,
      data: result,
    });
  },
);

export const processCheckInHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const input = checkInSchema.parse(req.body ?? {});
    const reservation = await processCheckIn(routeId(req), input, user);

    return sendSuccess(res, {
      message: `Check-in reservasi ${reservation.reservationCode} berhasil diproses. Kamar siap ditempati.`,
      data: reservation,
    });
  },
);

export const processCheckOutHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const input = checkOutSchema.parse(req.body ?? {});
    const reservation = await processCheckOut(routeId(req), input, user);

    return sendSuccess(res, {
      message: `Check-out reservasi ${reservation.reservationCode} berhasil diproses.`,
      data: reservation,
    });
  },
);
