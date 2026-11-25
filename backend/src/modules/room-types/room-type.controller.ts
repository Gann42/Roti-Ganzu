import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import {
  listRoomTypesQuerySchema,
  roomTypeInputSchema,
  updateRoomTypeStatusSchema,
} from "./room-type.schema.js";
import {
  createRoomType,
  deleteRoomType,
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
    const { roomTypes, meta } = await listRoomTypes(query);

    return sendSuccess(res, {
      message: "Daftar tipe kamar berhasil diambil",
      data: roomTypes,
      meta,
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
    const roomType = await createRoomType(input, requireUser(req).id);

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
    const roomType = await updateRoomType(
      routeId(req),
      input,
      requireUser(req).id,
    );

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
      requireUser(req).id,
    );

    return sendSuccess(res, {
      message: input.isActive
        ? "Tipe kamar berhasil diaktifkan"
        : "Tipe kamar berhasil dinonaktifkan",
      data: roomType,
    });
  },
);

export const deleteRoomTypeHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const roomType = await deleteRoomType(routeId(req), requireUser(req).id);

    return sendSuccess(res, {
      message: "Tipe kamar berhasil dihapus",
      data: roomType,
    });
  },
);
