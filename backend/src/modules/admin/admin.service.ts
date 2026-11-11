import { prisma } from "../../lib/prisma.js";
import type { AuthUser } from "../../types/auth.js";

const safeUserSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * Daftar pengguna untuk area admin. Endpoint ini sengaja hanya membaca data
 * dan menjadi bukti penerapan otorisasi berbasis role pada tahap ini.
 */
export function listUsers(): Promise<AuthUser[]> {
  return prisma.user.findMany({
    select: safeUserSelect,
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });
}
