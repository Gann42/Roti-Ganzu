import { hash } from "bcryptjs";

import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import { requireBakeryPrisma } from "../../lib/bakery-prisma.js";
import type { AuthUser, UserRole } from "../../types/auth.js";
import { ApiError } from "../../utils/api-error.js";
import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateUserInput,
} from "./user.schema.js";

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

function requireBakeryDatabase() {
  return requireBakeryPrisma("manajemen pengguna");
}

export async function listUsers(query: ListUsersQuery) {
  const { q, role, isActive, page, pageSize } = query;
  const skip = (page - 1) * pageSize;

  const db = requireBakeryDatabase();
  const where: BakeryPrisma.UserWhereInput = {
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(role ? { role } : {}),
    ...(isActive !== undefined ? { isActive } : {}),
  };

  const [users, total, totalUsers, activeAdmins, activeCashiers, inactiveUsers] =
    await Promise.all([
      db.user.findMany({
        where,
        select: safeUserSelect,
        orderBy: [{ role: "asc" }, { createdAt: "desc" }],
        skip,
        take: pageSize,
      }),
      db.user.count({ where }),
      db.user.count(),
      db.user.count({ where: { role: "ADMIN", isActive: true } }),
      db.user.count({ where: { role: "CASHIER", isActive: true } }),
      db.user.count({ where: { isActive: false } }),
    ]);

  return {
    users: users as AuthUser[],
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      summary: {
        totalUsers,
        activeAdmins,
        activeCashiers,
        inactiveUsers,
      },
      bakeryDatabaseReady: true,
    },
  };
}

export async function getUserById(id: string): Promise<AuthUser> {
  const db = requireBakeryDatabase();
  const user = await db.user.findUnique({
    where: { id },
    select: safeUserSelect,
  });

  if (!user) {
    throw ApiError.notFound("Pengguna tidak ditemukan.");
  }

  return {
    ...user,
    role: normalizeRole(user.role),
  };
}

export async function createUser(
  input: CreateUserInput,
  actorId: string,
): Promise<AuthUser> {
  const db = requireBakeryDatabase();

  const existing = await db.user.findFirst({
    where: {
      email: { equals: input.email, mode: "insensitive" },
    },
    select: { id: true },
  });

  if (existing) {
    throw ApiError.conflict("Email sudah terdaftar oleh pengguna lain.");
  }

  const passwordHash = await hash(input.password, 12);

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        password: passwordHash,
        role: input.role,
        isActive: input.isActive,
      },
      select: safeUserSelect,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "CREATE_USER",
        entity: "user",
        entityId: user.id,
        description: `Menambahkan akun ${user.role} (${user.email}) pada GANZU BAKERY`,
      },
    });

    return user;
  });

  return created as AuthUser;
}

export async function updateUser(
  id: string,
  input: UpdateUserInput,
  actorId: string,
): Promise<AuthUser> {
  const db = requireBakeryDatabase();

  const existing = await db.user.findUnique({
    where: { id },
    select: safeUserSelect,
  });

  if (!existing) {
    throw ApiError.notFound("Pengguna tidak ditemukan.");
  }

  // Admin tidak boleh menurunkan role atau menonaktifkan akunnya sendiri
  if (existing.id === actorId) {
    if (input.role !== "ADMIN") {
      throw ApiError.badRequest(
        "Anda tidak dapat mengubah role akun Anda sendiri menjadi Kasir.",
      );
    }
    if (input.isActive === false) {
      throw ApiError.badRequest(
        "Anda tidak dapat menonaktifkan akun Anda sendiri.",
      );
    }
  }

  // Pastikan selalu ada minimal 1 Admin aktif
  const nextIsActive = input.isActive ?? existing.isActive;
  if (
    existing.role === "ADMIN" &&
    existing.isActive &&
    (input.role !== "ADMIN" || !nextIsActive)
  ) {
    const otherActiveAdmins = await db.user.count({
      where: {
        role: "ADMIN",
        isActive: true,
        id: { not: existing.id },
      },
    });

    if (otherActiveAdmins === 0) {
      throw ApiError.badRequest(
        "Tidak dapat mengubah role atau menonaktifkan satu-satunya Admin aktif.",
      );
    }
  }

  const emailConflict = await db.user.findFirst({
    where: {
      email: { equals: input.email, mode: "insensitive" },
      id: { not: id },
    },
    select: { id: true },
  });

  if (emailConflict) {
    throw ApiError.conflict("Email sudah digunakan oleh pengguna lain.");
  }

  const updated = await db.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id },
      data: {
        name: input.name,
        email: input.email,
        role: input.role,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      select: safeUserSelect,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "UPDATE_USER",
        entity: "user",
        entityId: user.id,
        description: `Memperbarui profil/role pengguna ${user.email} (${user.role})`,
      },
    });

    return user;
  });

  return updated as AuthUser;
}

export async function updateUserStatus(
  id: string,
  isActive: boolean,
  actorId: string,
): Promise<AuthUser> {
  const db = requireBakeryDatabase();

  const existing = await db.user.findUnique({
    where: { id },
    select: safeUserSelect,
  });

  if (!existing) {
    throw ApiError.notFound("Pengguna tidak ditemukan.");
  }

  if (existing.id === actorId && !isActive) {
    throw ApiError.badRequest(
      "Anda tidak dapat menonaktifkan akun Anda sendiri.",
    );
  }

  if (existing.role === "ADMIN" && existing.isActive && !isActive) {
    const otherActiveAdmins = await db.user.count({
      where: {
        role: "ADMIN",
        isActive: true,
        id: { not: existing.id },
      },
    });

    if (otherActiveAdmins === 0) {
      throw ApiError.badRequest(
        "Minimal harus ada satu Admin aktif di GANZU BAKERY.",
      );
    }
  }

  const updated = await db.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id },
      data: { isActive },
      select: safeUserSelect,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: isActive ? "ACTIVATE_USER" : "DEACTIVATE_USER",
        entity: "user",
        entityId: user.id,
        description: `${isActive ? "Mengaktifkan" : "Menonaktifkan"} akun ${user.email}`,
      },
    });

    return user;
  });

  return updated as AuthUser;
}

export async function resetUserPassword(
  id: string,
  password: string,
  actorId: string,
): Promise<AuthUser> {
  const db = requireBakeryDatabase();

  const existing = await db.user.findUnique({
    where: { id },
    select: safeUserSelect,
  });

  if (!existing) {
    throw ApiError.notFound("Pengguna tidak ditemukan.");
  }

  const passwordHash = await hash(password, 12);

  const updated = await db.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id },
      data: { password: passwordHash },
      select: safeUserSelect,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "RESET_USER_PASSWORD",
        entity: "user",
        entityId: user.id,
        description: `Mengatur ulang password akun ${user.email}`,
      },
    });

    return user;
  });

  return updated as AuthUser;
}

export async function deleteUser(
  id: string,
  actorId: string,
): Promise<AuthUser> {
  const db = requireBakeryDatabase();

  const existing = await db.user.findUnique({
    where: { id },
    select: {
      ...safeUserSelect,
      _count: {
        select: {
          sales: true,
          voidedSales: true,
          salePayments: true,
          stockMovements: true,
          activityLogs: true,
        },
      },
    },
  });

  if (!existing) {
    throw ApiError.notFound("Pengguna tidak ditemukan.");
  }

  if (existing.id === actorId) {
    throw ApiError.badRequest("Anda tidak dapat menghapus akun Anda sendiri.");
  }

  if (existing.role === "ADMIN" && existing.isActive) {
    const otherActiveAdmins = await db.user.count({
      where: {
        role: "ADMIN",
        isActive: true,
        id: { not: existing.id },
      },
    });

    if (otherActiveAdmins === 0) {
      throw ApiError.badRequest(
        "Tidak dapat menghapus satu-satunya Admin aktif.",
      );
    }
  }

  const totalHistory =
    existing._count.sales +
    existing._count.voidedSales +
    existing._count.salePayments +
    existing._count.stockMovements +
    existing._count.activityLogs;

  if (totalHistory > 0) {
    throw ApiError.conflict(
      "Pengguna yang sudah memiliki riwayat transaksi, stok, atau log aktivitas tidak dapat dihapus permanen. Nonaktifkan akun ini sebagai gantinya.",
    );
  }

  const deleted = await db.$transaction(async (tx) => {
    const user = await tx.user.delete({
      where: { id },
      select: safeUserSelect,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "DELETE_USER",
        entity: "user",
        entityId: user.id,
        description: `Menghapus akun pengguna ${user.email} (${user.role})`,
      },
    });

    return user;
  });

  return deleted as AuthUser;
}
