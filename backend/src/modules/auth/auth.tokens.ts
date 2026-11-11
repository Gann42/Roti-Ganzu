import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";

import { env } from "../../config/env.js";
import type { UserRole } from "../../generated/prisma/client.js";
import type { JwtAccessPayload } from "../../types/auth.js";

const JWT_ISSUER = "pohon-inn-api";
const JWT_AUDIENCE = "pohon-inn-client";

export function signAccessToken(user: { id: string; role: UserRole }) {
  return jwt.sign(
    {
      role: user.role,
      type: "access",
    },
    env.JWT_SECRET,
    {
      subject: user.id,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
      algorithm: "HS256",
    },
  );
}

export function verifyAccessToken(token: string): JwtAccessPayload {
  const decoded = jwt.verify(token, env.JWT_SECRET, {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    algorithms: ["HS256"],
  });

  if (
    typeof decoded === "string" ||
    !decoded.sub ||
    decoded.type !== "access" ||
    (decoded.role !== "ADMIN" && decoded.role !== "RECEPTIONIST")
  ) {
    throw new Error("Payload token tidak valid.");
  }

  return decoded as JwtAccessPayload;
}

/**
 * Mengubah JWT_EXPIRES_IN (misalnya 1h atau 7d) menjadi milidetik
 * untuk maxAge cookie. Nilai sudah divalidasi oleh env schema.
 */
export function accessTokenMaxAgeMs() {
  const match = /^(\d+)([smhd])$/.exec(env.JWT_EXPIRES_IN);
  if (!match) {
    return 60 * 60 * 1_000;
  }

  const value = Number(match[1]);
  const unit = match[2];
  const factor =
    unit === "s"
      ? 1_000
      : unit === "m"
        ? 60 * 1_000
        : unit === "h"
          ? 60 * 60 * 1_000
          : 24 * 60 * 60 * 1_000;

  return value * factor;
}
