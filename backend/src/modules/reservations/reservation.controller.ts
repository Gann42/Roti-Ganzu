import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import {
  createReservationSchema,
  listReservationsQuerySchema,
  updateReservationSchema,
  updateReservationStatusSchema,
} from "./reservation.schema.js";
import {
  createReservation,
  deleteReservation,
  getReservation,
  listReservations,
  updateReservation,
  updateReservationStatus,
} from "./reservation.service.js";

function routeId(req: Request) {
  const id = req.params.id;
  return typeof id === "string" ? id : "";
}

export const listReservationsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listReservationsQuerySchema.parse(req.query);
    const { reservations, meta } = await listReservations(query);

    return sendSuccess(res, {
      message: "Daftar reservasi berhasil diambil",
      data: reservations,
      meta,
    });
  },
);

export const getReservationHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const reservation = await getReservation(routeId(req));

    return sendSuccess(res, {
      message: "Detail reservasi berhasil diambil",
      data: reservation,
    });
  },
);

export const createReservationHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const input = createReservationSchema.parse(req.body);
    const reservation = await createReservation(input, user.id);

    return sendSuccess(res, {
      status: 201,
      message: "Reservasi berhasil dibuat",
      data: reservation,
    });
  },
);

export const updateReservationHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const input = updateReservationSchema.parse(req.body);
    const reservation = await updateReservation(routeId(req), input, user.id);

    return sendSuccess(res, {
      message: "Reservasi berhasil diperbarui",
      data: reservation,
    });
  },
);

export const updateReservationStatusHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const input = updateReservationStatusSchema.parse(req.body);
    const reservation = await updateReservationStatus(
      routeId(req),
      input,
      user.id,
    );

    return sendSuccess(res, {
      message: "Status reservasi berhasil diperbarui",
      data: reservation,
    });
  },
);

export const deleteReservationHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const reservation = await deleteReservation(routeId(req), user.id);

    return sendSuccess(res, {
      message: "Reservasi berhasil dihapus",
      data: reservation,
    });
  },
);
