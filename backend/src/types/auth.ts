import type { UserRole } from "../generated/prisma/client.js";

/**
 * Data pengguna yang aman dikirim ke client.
 * Password dan hash-nya tidak pernah menjadi bagian dari tipe ini.
 */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface JwtAccessPayload {
  sub: string;
  role: UserRole;
  type: "access";
  iat?: number;
  exp?: number;
  iss?: string;
  aud?: string;
}
