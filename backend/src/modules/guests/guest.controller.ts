import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import { guestInputSchema, listGuestsQuerySchema } from "./guest.schema.js";
import {
  createGuest,
  deleteGuest,
  getGuest,
  listGuests,
  updateGuest,
} from "./guest.service.js";

function routeId(req: Request) {
  const id = req.params.id;
  return typeof id === "string" ? id : "";
}

export const listGuestsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listGuestsQuerySchema.parse(req.query);
    const { guests, meta } = await listGuests(query);

    return sendSuccess(res, {
      message: "Daftar tamu berhasil diambil",
      data: guests,
      meta,
    });
  },
);

export const getGuestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const guest = await getGuest(routeId(req));

    return sendSuccess(res, {
      message: "Detail tamu berhasil diambil",
      data: guest,
    });
  },
);

export const createGuestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = guestInputSchema.parse(req.body);
    const guest = await createGuest(input, requireUser(req).id);

    return sendSuccess(res, {
      status: 201,
      message: "Tamu berhasil ditambahkan",
      data: guest,
    });
  },
);

export const updateGuestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = guestInputSchema.parse(req.body);
    const guest = await updateGuest(routeId(req), input, requireUser(req).id);

    return sendSuccess(res, {
      message: "Data tamu berhasil diperbarui",
      data: guest,
    });
  },
);

export const deleteGuestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const guest = await deleteGuest(routeId(req), requireUser(req).id);

    return sendSuccess(res, {
      message: "Tamu berhasil dihapus",
      data: guest,
    });
  },
);
