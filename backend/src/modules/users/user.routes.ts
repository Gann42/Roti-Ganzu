import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  createUserHandler,
  deleteUserHandler,
  getUserByIdHandler,
  listUsersHandler,
  resetUserPasswordHandler,
  updateUserHandler,
  updateUserStatusHandler,
} from "./user.controller.js";
import {
  createUserSchema,
  resetUserPasswordSchema,
  updateUserSchema,
  updateUserStatusSchema,
} from "./user.schema.js";

export const userRouter = Router();

// Seluruh endpoint manajemen pengguna khusus untuk ADMIN GANZU BAKERY.
// Kasir (CASHIER) akan menerima 403 Forbidden.
userRouter.use(authenticateToken, authorizeRole("ADMIN"));

userRouter.get("/", listUsersHandler);
userRouter.get("/:id", getUserByIdHandler);
userRouter.post("/", validateRequest(createUserSchema), createUserHandler);
userRouter.put("/:id", validateRequest(updateUserSchema), updateUserHandler);
userRouter.patch(
  "/:id/status",
  validateRequest(updateUserStatusSchema),
  updateUserStatusHandler,
);
userRouter.patch(
  "/:id/password",
  validateRequest(resetUserPasswordSchema),
  resetUserPasswordHandler,
);
userRouter.delete("/:id", deleteUserHandler);
