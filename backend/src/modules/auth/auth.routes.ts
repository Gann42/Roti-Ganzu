import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  loginHandler,
  logoutHandler,
  meHandler,
} from "./auth.controller.js";
import { loginSchema } from "./auth.schema.js";

export const authRouter = Router();

authRouter.post("/login", validateRequest(loginSchema), loginHandler);
authRouter.post("/logout", logoutHandler);
authRouter.get("/me", authenticateToken, meHandler);
