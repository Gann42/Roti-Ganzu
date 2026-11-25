import type { Request, Response } from "express";

import type { RoomStatus } from "../../generated/prisma/client.js";
import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import {
  createRoomSchema,
  listRoomsQuerySchema,
  updateRoomSchema,
  updateRoomStatusSchema,
} from "./room.schema.js";
import {
  createRoom,
  deleteRoom,
  getRoom,
  listRooms,
  updateRoom,
  updateRoomStatus,
} from "./room.service.js";

function routeId(req: Request) {
  const id = req.params.id;
  return typeof id === "string" ? id : "";
}

export const listRoomsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listRoomsQuerySchema.parse(req.query);
    const { rooms, meta } = await listRooms(query);

    return sendSuccess(res, {
      message: "Daftar kamar berhasil diambil",
      data: rooms,
      meta,
    });
  },
);

export const getRoomHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const room = await getRoom(routeId(req));

    return sendSuccess(res, {
      message: "Detail kamar berhasil diambil",
      data: room,
    });
  },
);

export const createRoomHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = createRoomSchema.parse(req.body);
    const room = await createRoom(input, requireUser(req).id);

    return sendSuccess(res, {
      status: 201,
      message: "Kamar berhasil ditambahkan",
      data: room,
    });
  },
);

export const updateRoomHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = updateRoomSchema.parse(req.body);
    const room = await updateRoom(routeId(req), input, requireUser(req).id);

    return sendSuccess(res, {
      message: "Kamar berhasil diperbarui",
      data: room,
    });
  },
);

export const updateRoomStatusHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = updateRoomStatusSchema.parse(req.body);
    const room = await updateRoomStatus(
      routeId(req),
      input.status as RoomStatus,
      requireUser(req).id,
    );

    return sendSuccess(res, {
      message: "Status kamar berhasil diperbarui",
      data: room,
    });
  },
);

export const deleteRoomHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const room = await deleteRoom(routeId(req), requireUser(req).id);

    return sendSuccess(res, {
      message: "Kamar berhasil dihapus",
      data: room,
    });
  },
);
