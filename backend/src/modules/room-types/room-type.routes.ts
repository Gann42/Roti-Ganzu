import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import {
  createRoomTypeHandler,
  deleteRoomTypeHandler,
  getRoomTypeHandler,
  listRoomTypesHandler,
  updateRoomTypeHandler,
  updateRoomTypeStatusHandler,
} from "./room-type.controller.js";

export const roomTypeRouter = Router();

roomTypeRouter.use(authenticateToken);

// Admin dan Resepsionis boleh melihat tipe kamar.
roomTypeRouter.get(
  "/",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  listRoomTypesHandler,
);
roomTypeRouter.get(
  "/:id",
  authorizeRole("ADMIN", "RECEPTIONIST"),
  getRoomTypeHandler,
);

// Perubahan tipe kamar, termasuk harga, hanya untuk Admin.
roomTypeRouter.post("/", authorizeRole("ADMIN"), createRoomTypeHandler);
roomTypeRouter.put("/:id", authorizeRole("ADMIN"), updateRoomTypeHandler);
roomTypeRouter.patch(
  "/:id/status",
  authorizeRole("ADMIN"),
  updateRoomTypeStatusHandler,
);
roomTypeRouter.delete("/:id", authorizeRole("ADMIN"), deleteRoomTypeHandler);
