import { compare } from "bcryptjs";

import { requireBakeryPrisma } from "../../lib/bakery-prisma.js";
import type { AuthUser, UserRole } from "../../types/auth.js";
import { ApiError } from "../../utils/api-error.js";
import type { LoginInput } from "./auth.schema.js";

/**
 * Field pengguna yang aman dikirim ke client.
 * Password hanya diambil terpisah saat proses login dan tidak pernah
 * dimasukkan ke hasil fungsi ini.
 */
const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

function normalizeRole(role: string): UserRole {
  return role === "ADMIN" ? "ADMIN" : "CASHIER";
}

function toAuthUser(raw: {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): AuthUser {
  return {
    id: raw.id,
    name: raw.name,
    email: raw.email,
    role: normalizeRole(raw.role),
    isActive: raw.isActive,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export async function login(input: LoginInput): Promise<AuthUser> {
  const db = requireBakeryPrisma("autentikasi pengguna");
  const user = await db.user.findFirst({
    where: {
      email: {
        equals: input.email,
        mode: "insensitive",
      },
    },
    select: {
      ...safeUserSelect,
      password: true,
    },
  });

  // Pesan yang sama untuk email tidak terdaftar dan password salah agar
  // penyerang tidak dapat memastikan email mana yang memiliki akun.
  if (!user) {
    throw ApiError.unauthorized("Email atau password salah.");
  }

  const passwordMatches = await compare(input.password, user.password);

  if (!passwordMatches) {
    throw ApiError.unauthorized("Email atau password salah.");
  }

  if (!user.isActive) {
    throw ApiError.forbidden(
      "Akun Anda tidak aktif. Hubungi administrator GANZU BAKERY untuk mengaktifkannya kembali.",
    );
  }

  const authUser = toAuthUser(user);

  // Catat aktivitas LOGIN hanya setelah autentikasi berhasil (tanpa menyimpan password/token).
  await db.activityLog
    .create({
      data: {
        userId: authUser.id,
        action: "LOGIN",
        entity: "auth",
        entityId: authUser.id,
        description: `${authUser.name} (${authUser.role}) berhasil login ke GANZU BAKERY`,
      },
    })
    .catch(() => undefined);

  return authUser;
}

export async function recordLogoutActivity(user: {
  id: string;
  name: string;
  role: UserRole;
}): Promise<void> {
  const db = requireBakeryPrisma("pencatatan aktivitas logout");

  await db.activityLog
    .create({
      data: {
        userId: user.id,
        action: "LOGOUT",
        entity: "auth",
        entityId: user.id,
        description: `${user.name} (${user.role}) keluar (logout) dari GANZU BAKERY`,
      },
    })
    .catch(() => undefined);
}

/**
 * Dipakai middleware untuk memuat ulang pengguna dari database pada setiap
 * request terautentikasi. Dengan begitu perubahan role atau penonaktifan akun
 * langsung berlaku tanpa menunggu token kedaluwarsa.
 */
export async function findActiveUserById(id: string): Promise<AuthUser | null> {
  const db = requireBakeryPrisma("verifikasi sesi pengguna");
  const user = await db.user.findFirst({
    where: { id, isActive: true },
    select: safeUserSelect,
  });

  return user ? toAuthUser(user) : null;
}
