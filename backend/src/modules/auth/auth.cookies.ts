import type { CookieOptions, Response } from "express";

import { env } from "../../config/env.js";
import { accessTokenMaxAgeMs } from "./auth.tokens.js";

export const AUTH_COOKIE_NAME = "pohoninn_session";

const baseCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

export function setAuthCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...baseCookieOptions,
    maxAge: accessTokenMaxAgeMs(),
  });
}

export function clearAuthCookie(res: Response) {
  res.clearCookie(AUTH_COOKIE_NAME, baseCookieOptions);
}
