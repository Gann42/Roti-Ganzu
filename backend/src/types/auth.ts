/**
 * Role pengguna GANZU BAKERY POS.
 * ADMIN memiliki akses penuh; CASHIER memiliki akses operasional kasir.
 */
export type UserRole = "ADMIN" | "CASHIER";

/**
 * Alias kompatibilitas untuk route Hotel lama sebelum tahap pembersihan (Tahap 7).
 */
export type AllowedRole = UserRole | "RECEPTIONIST";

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
