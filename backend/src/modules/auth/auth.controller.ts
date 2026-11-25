import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import {
  AUTH_COOKIE_NAME,
  clearAuthCookie,
  setAuthCookie,
} from "./auth.cookies.js";
import type { LoginInput } from "./auth.schema.js";
import {
  findActiveUserById,
  login,
  recordLogoutActivity,
} from "./auth.service.js";
import { signAccessToken, verifyAccessToken } from "./auth.tokens.js";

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

export const logoutHandler = asyncHandler(
  async (req: Request, res: Response) => {
    // Jika sesi valid sedang aktif, catat aktivitas LOGOUT tanpa pernah menyimpan token/cookie.
    const cookieToken =
      typeof req.cookies?.[AUTH_COOKIE_NAME] === "string"
        ? (req.cookies[AUTH_COOKIE_NAME] as string)
        : null;

    if (cookieToken) {
      try {
        const payload = verifyAccessToken(cookieToken);
        const activeUser = await findActiveUserById(payload.sub);
        if (activeUser) {
          await recordLogoutActivity(activeUser);
        }
      } catch {
        // Token kedaluwarsa/tidak valid tetap dibersihkan tanpa menggagalkan logout.
      }
    }

    clearAuthCookie(res);

    return sendSuccess(res, {
      message: "Logout berhasil",
      data: null,
    });
  },
);

export const meHandler = (req: Request, res: Response) => {
  return sendSuccess(res, {
    message: "Profil pengguna berhasil diambil",
    data: req.user,
  });
};
