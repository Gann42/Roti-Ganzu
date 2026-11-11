import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { clearAuthCookie, setAuthCookie } from "./auth.cookies.js";
import type { LoginInput } from "./auth.schema.js";
import { login } from "./auth.service.js";
import { signAccessToken } from "./auth.tokens.js";

export const loginHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const input = req.body as LoginInput;
    const user = await login(input);

    // Token hanya dikirim melalui cookie HttpOnly, bukan di body response,
    // sehingga tidak dapat dibaca JavaScript di browser.
    setAuthCookie(res, signAccessToken(user));

    return sendSuccess(res, {
      message: "Login berhasil",
      data: user,
    });
  },
);

export const logoutHandler = (_req: Request, res: Response) => {
  clearAuthCookie(res);

  return sendSuccess(res, {
    message: "Logout berhasil",
    data: null,
  });
};

export const meHandler = (req: Request, res: Response) => {
  return sendSuccess(res, {
    message: "Profil pengguna berhasil diambil",
    data: req.user,
  });
};
