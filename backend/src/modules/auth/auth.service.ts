import { compare } from "bcryptjs";

import { prisma } from "../../lib/prisma.js";
import type { AuthUser } from "../../types/auth.js";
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

export async function login(input: LoginInput): Promise<AuthUser> {
  // `findFirst` dengan mode insensitive membuat login tetap berfungsi bila
  // data lama tersimpan dengan huruf besar/kecil berbeda. Input sendiri sudah
  // dinormalisasi menjadi lowercase oleh schema login.
  const user = await prisma.user.findFirst({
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
      "Akun Anda tidak aktif. Hubungi administrator untuk mengaktifkannya kembali.",
    );
  }

  const { password: _password, ...safeUser } = user;
  return safeUser;
}

/**
 * Dipakai middleware untuk memuat ulang pengguna dari database pada setiap
 * request terautentikasi. Dengan begitu perubahan role atau penonaktifan akun
 * langsung berlaku tanpa menunggu token kedaluwarsa.
 */
export async function findActiveUserById(id: string): Promise<AuthUser | null> {
  return prisma.user.findFirst({
    where: { id, isActive: true },
    select: safeUserSelect,
  });
}
