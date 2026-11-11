import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import {
  listRoomTypesQuerySchema,
  roomTypeInputSchema,
  updateRoomTypeStatusSchema,
} from "./room-type.schema.js";
import {
  createRoomType,
  getRoomType,
  listRoomTypes,
  updateRoomType,
  updateRoomTypeStatus,
} from "./room-type.service.js";

function routeId(req: Request) {
  const id = req.params.id;
  return typeof id === "string" ? id : "";
}

export const listRoomTypesHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listRoomTypesQuerySchema.parse(req.query);
    const roomTypes = await listRoomTypes(query);

    return sendSuccess(res, {
      message: "Daftar tipe kamar berhasil diambil",
      data: roomTypes,
      meta: {
        total: roomTypes.length,
        active: roomTypes.filter((roomType) => roomType.isActive).length,
      },
    });
  },
);

export const getRoomTypeHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const roomType = await getRoomType(routeId(req));

    return sendSuccess(res, {
      message: "Detail tipe kamar berhasil diambil",
      data: roomType,
    });
  },
);

export const createRoomTypeHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = roomTypeInputSchema.parse(req.body);
    const roomType = await createRoomType(input);

    return sendSuccess(res, {
      status: 201,
      message: "Tipe kamar berhasil ditambahkan",
      data: roomType,
    });
  },
);

export const updateRoomTypeHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = roomTypeInputSchema.parse(req.body);
    const roomType = await updateRoomType(routeId(req), input);

    return sendSuccess(res, {
      message: "Tipe kamar berhasil diperbarui",
      data: roomType,
    });
  },
);

export const updateRoomTypeStatusHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = updateRoomTypeStatusSchema.parse(req.body);
    const roomType = await updateRoomTypeStatus(
      routeId(req),
      input.isActive,
    );

    return sendSuccess(res, {
      message: input.isActive
        ? "Tipe kamar berhasil diaktifkan"
        : "Tipe kamar berhasil dinonaktifkan",
      data: roomType,
    });
  },
);
