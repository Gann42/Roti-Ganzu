import { Router } from "express";
import { adminRouter } from "../modules/admin/admin.routes.js";
import { authRouter } from "../modules/auth/auth.routes.js";
import { healthRouter } from "../modules/health/health.routes.js";
import { reservationRouter } from "../modules/reservations/reservation.routes.js";
import { roomTypeRouter } from "../modules/room-types/room-type.routes.js";
import { roomRouter } from "../modules/rooms/room.routes.js";

export const apiRouter = Router();

apiRouter.use("/health", healthRouter);
apiRouter.use("/auth", authRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/reservations", reservationRouter);
apiRouter.use("/rooms", roomRouter);
apiRouter.use("/room-types", roomTypeRouter);
