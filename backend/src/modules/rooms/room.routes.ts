import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import {
  createRoomHandler,
  deleteRoomHandler,
  getRoomHandler,
  listRoomsHandler,
  updateRoomHandler,
  updateRoomStatusHandler,
} from "./room.controller.js";

export const roomRouter = Router();

roomRouter.use(authenticateToken);

// Admin dan Resepsionis boleh melihat data kamar.
roomRouter.get("/", authorizeRole("ADMIN", "RECEPTIONIST"), listRoomsHandler);
roomRouter.get(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getRoomHandler,
);

// Seluruh perubahan data kamar hanya untuk Admin.
roomRouter.post("/", authorizeRole("ADMIN"), createRoomHandler);
roomRouter.put("/:id", authorizeRole("ADMIN"), updateRoomHandler);
roomRouter.patch(
  "/:id/status",
  authorizeRole("ADMIN"),
  updateRoomStatusHandler,
);
roomRouter.delete("/:id", authorizeRole("ADMIN"), deleteRoomHandler);
