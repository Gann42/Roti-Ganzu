import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { createReservationSchema } from "./reservation.schema.js";
import { createReservation } from "./reservation.service.js";

export const createReservationHandler = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) {
      throw ApiError.unauthorized();
    }

    const input = createReservationSchema.parse(req.body);
    const reservation = await createReservation(input, req.user.id);

    return sendSuccess(res, {
      status: 201,
      message: "Reservasi berhasil dibuat",
      data: reservation,
    });
  },
);
