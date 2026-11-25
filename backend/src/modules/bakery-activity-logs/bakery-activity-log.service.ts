import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";
import type { UserRole } from "../../types/auth.js";
import { ApiError } from "../../utils/api-error.js";
import { jakartaDateRangeToUtc } from "../../utils/jakarta-time.js";
import type { ListBakeryActivityLogsQuery } from "./bakery-activity-log.schema.js";

/**
 * Daftar aktivitas operasional yang boleh dilihat oleh Kasir (hanya milik dirinya sendiri).
 * Aktivitas sensitif Admin (manajemen user, supplier, modal/produk, penyesuaian stok,
 * pengaturan toko) tidak pernah ditampilkan ke Kasir.
 */
export const CASHIER_ALLOWED_ACTIONS = [
  "LOGIN",
  "LOGOUT",
  "CREATE_SALE",
] as const;

export interface BakeryActivityLogDTO {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  description: string | null;
  createdAt: Date;
  user: {
    id: string;
    name: string;
    role: string;
  };
}

const logInclude = {
  user: {
    select: {
      id: true,
      name: true,
      role: true,
    },
  },
} as const;

function buildDateFilter(
  startDate?: string,
  endDate?: string,
): BakeryPrisma.DateTimeFilter | undefined {
  if (!startDate && !endDate) return undefined;

  const effectiveStart = startDate ?? "2020-01-01";
  const effectiveEnd = endDate ?? "2099-12-31";
  if (startDate && endDate && startDate > endDate) {
    throw ApiError.badRequest(
      "Tanggal mulai tidak boleh lebih besar dari tanggal akhir.",
    );
  }

  const gte = startDate
    ? new Date(`${effectiveStart}T00:00:00.000+07:00`)
    : undefined;
  const lte = endDate
    ? new Date(`${effectiveEnd}T23:59:59.999+07:00`)
    : undefined;

  if (startDate && endDate) {
    return jakartaDateRangeToUtc(startDate, endDate);
  }

  return {
    ...(gte ? { gte } : {}),
    ...(lte ? { lte } : {}),
  };
}

export async function listBakeryActivityLogs(
  query: ListBakeryActivityLogsQuery,
  actorId: string,
  actorRole: UserRole,
) {
  const { q, userId, action, startDate, endDate, page, pageSize } = query;
  const skip = (page - 1) * pageSize;
  const isAdmin = actorRole === "ADMIN";

  const createdAt = buildDateFilter(startDate, endDate);

  if (!isBakeryDatabaseConfigured()) {
    return {
      logs: [] as BakeryActivityLogDTO[],
      meta: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        scope: isAdmin ? "ALL" : "SELF_OPERATIONAL",
        bakeryDatabaseReady: false,
      },
    };
  }

  // Jika Kasir meminta filter userId milik orang lain atau action Admin -> kembalikan kosong/403
  if (!isAdmin && userId && userId !== actorId) {
    throw ApiError.forbidden(
      "Kasir tidak memiliki izin untuk melihat log aktivitas pengguna lain.",
    );
  }

  if (
    !isAdmin &&
    action &&
    !(CASHIER_ALLOWED_ACTIONS as readonly string[]).includes(action)
  ) {
    throw ApiError.forbidden(
      "Kasir tidak memiliki izin untuk melihat jenis aktivitas administratif tersebut.",
    );
  }

  const db = getBakeryPrisma();

  const where: BakeryPrisma.ActivityLogWhereInput = {
    ...(isAdmin
      ? {
          ...(userId ? { userId } : {}),
          ...(action ? { action } : {}),
        }
      : {
          userId: actorId,
          action: action
            ? action
            : { in: [...CASHIER_ALLOWED_ACTIONS] },
        }),
    ...(createdAt ? { createdAt } : {}),
    ...(q
      ? {
          OR: [
            { action: { contains: q, mode: "insensitive" } },
            { entity: { contains: q, mode: "insensitive" } },
            { entityId: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
            ...(isAdmin
              ? [{ user: { name: { contains: q, mode: "insensitive" as const } } }]
              : []),
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    db.activityLog.findMany({
      where,
      include: logInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: pageSize,
    }),
    db.activityLog.count({ where }),
  ]);

  return {
    logs: rows as BakeryActivityLogDTO[],
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      scope: isAdmin ? "ALL" : "SELF_OPERATIONAL",
      bakeryDatabaseReady: true,
    },
  };
}

export async function getBakeryActivityLogById(
  id: string,
  actorId: string,
  actorRole: UserRole,
): Promise<BakeryActivityLogDTO> {
  const db = requireBakeryPrisma("detail log aktivitas");

  const log = await db.activityLog.findUnique({
    where: { id },
    include: logInclude,
  });

  if (!log) {
    throw ApiError.notFound("Log aktivitas tidak ditemukan.");
  }

  if (actorRole !== "ADMIN") {
    const allowedAction = (
      CASHIER_ALLOWED_ACTIONS as readonly string[]
    ).includes(log.action);
    if (log.userId !== actorId || !allowedAction) {
      throw ApiError.forbidden(
        "Anda tidak memiliki izin untuk melihat detail log aktivitas ini.",
      );
    }
  }

  return log as BakeryActivityLogDTO;
}

export async function getBakeryActivityLogFilters(
  actorId: string,
  actorRole: UserRole,
) {
  const isAdmin = actorRole === "ADMIN";

  if (!isBakeryDatabaseConfigured()) {
    return {
      users: [],
      actions: isAdmin ? [] : [...CASHIER_ALLOWED_ACTIONS],
    };
  }

  const db = getBakeryPrisma();

  if (!isAdmin) {
    const self = await db.user.findUnique({
      where: { id: actorId },
      select: { id: true, name: true, role: true },
    });

    return {
      users: self ? [self] : [],
      actions: [...CASHIER_ALLOWED_ACTIONS],
    };
  }

  const [users, distinctActions] = await Promise.all([
    db.user.findMany({
      select: { id: true, name: true, role: true },
      orderBy: [{ role: "asc" }, { name: "asc" }],
    }),
    db.activityLog.findMany({
      distinct: ["action"],
      select: { action: true },
      orderBy: { action: "asc" },
    }),
  ]);

  return {
    users,
    actions: distinctActions.map((row) => row.action),
  };
}
