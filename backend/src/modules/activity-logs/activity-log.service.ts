import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import type { ListActivityLogsQuery } from "./activity-log.schema.js";

const activityLogInclude = {
  user: {
    select: {
      id: true,
      name: true,
      role: true,
    },
  },
} satisfies Prisma.ActivityLogInclude;

/**
 * Daftar audit aktivitas sistem. Hanya ADMIN yang boleh mengakses endpoint
 * ini; data pengguna dibatasi pada id, nama, dan role.
 */
export async function listActivityLogs(query: ListActivityLogsQuery) {
  const filters: Prisma.ActivityLogWhereInput[] = [];

  if (query.action) {
    filters.push({ action: query.action });
  }

  if (query.entity) {
    filters.push({ entity: query.entity });
  }

  if (query.q) {
    filters.push({
      OR: [
        {
          description: {
            contains: query.q,
            mode: "insensitive",
          },
        },
        {
          action: {
            contains: query.q,
            mode: "insensitive",
          },
        },
        {
          entity: {
            contains: query.q,
            mode: "insensitive",
          },
        },
        {
          user: {
            is: {
              name: {
                contains: query.q,
                mode: "insensitive",
              },
            },
          },
        },
      ],
    });
  }

  const where: Prisma.ActivityLogWhereInput =
    filters.length > 0 ? { AND: filters } : {};

  const [logs, total, actionRows, entityRows] = await Promise.all([
    prisma.activityLog.findMany({
      where,
      include: activityLogInclude,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.activityLog.count({ where }),
    prisma.activityLog.findMany({
      distinct: ["action"],
      select: { action: true },
      orderBy: { action: "asc" },
    }),
    prisma.activityLog.findMany({
      distinct: ["entity"],
      select: { entity: true },
      orderBy: { entity: "asc" },
    }),
  ]);

  return {
    logs,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      actions: actionRows.map((row) => row.action),
      entities: entityRows.map((row) => row.entity),
    },
  };
}
