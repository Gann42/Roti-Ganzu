import type { CookieOptions, Response } from "express";

import { env } from "../../config/env.js";
import { accessTokenMaxAgeMs } from "./auth.tokens.js";

export const AUTH_COOKIE_NAME = "ganzu_bakery_session";
export const LEGACY_AUTH_COOKIE_NAME = "pohoninn_session";

const resolvedSameSite: "lax" | "strict" | "none" =
  env.COOKIE_SAME_SITE ?? (env.NODE_ENV === "production" ? "none" : "lax");

// Browser mewajibkan Secure=true kapan pun SameSite="none", dan selalu wajib di mode production.
const resolvedSecure =
  env.NODE_ENV === "production" || resolvedSameSite === "none";

export const baseCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: resolvedSecure,
  sameSite: resolvedSameSite,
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
  res.clearCookie(LEGACY_AUTH_COOKIE_NAME, baseCookieOptions);
}
