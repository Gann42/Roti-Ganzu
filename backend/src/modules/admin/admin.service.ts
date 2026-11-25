import { requireBakeryPrisma } from "../../lib/bakery-prisma.js";
import type { AuthUser, UserRole } from "../../types/auth.js";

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

/**
 * Daftar pengguna untuk area admin.
 */
export async function listUsers(): Promise<AuthUser[]> {
  const db = requireBakeryPrisma("daftar pengguna admin");
  const rows = await db.user.findMany({
    select: safeUserSelect,
    orderBy: [{ role: "asc" }, { name: "asc" }],
  });

  return rows.map((row) => ({
    ...row,
    role: normalizeRole(row.role),
  }));
}
