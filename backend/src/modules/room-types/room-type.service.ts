import { Prisma } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity-log.js";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../utils/api-error.js";
import type {
  ListRoomTypesQuery,
  RoomTypeInput,
} from "./room-type.schema.js";

const roomTypeInclude = {
  _count: { select: { rooms: true } },
} as const;

const duplicateNameMessage =
  "Nama tipe kamar sudah digunakan. Pilih nama lain.";

function isUniqueNameError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

function isRecordNotFoundError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  );
}

async function assertNameAvailable(
  tx: Prisma.TransactionClient,
  name: string,
  excludeId?: string,
) {
  const existing = await tx.roomType.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });

  if (existing) {
    throw ApiError.conflict(duplicateNameMessage);
  }
}

function toDecimal(value: number) {
  return new Prisma.Decimal(value.toFixed(2));
}

export async function listRoomTypes(query: ListRoomTypesQuery) {
  const where: Prisma.RoomTypeWhereInput = {
    ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    ...(query.q
      ? {
          OR: [
            { name: { contains: query.q, mode: "insensitive" } },
            { description: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [roomTypes, total, active] = await Promise.all([
    prisma.roomType.findMany({
      where,
      include: roomTypeInclude,
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.roomType.count({ where }),
    prisma.roomType.count({
      where: { ...where, isActive: true },
    }),
  ]);

  return {
    roomTypes,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      active,
    },
  };
}

export async function getRoomType(id: string) {
  const roomType = await prisma.roomType.findUnique({
    where: { id },
    include: roomTypeInclude,
  });

  if (!roomType) {
    throw ApiError.notFound("Tipe kamar tidak ditemukan.");
  }

  return roomType;
}

export async function createRoomType(input: RoomTypeInput, actorId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      await assertNameAvailable(tx, input.name);

      const roomType = await tx.roomType.create({
        data: {
          name: input.name,
          description: input.description ?? null,
          capacity: input.capacity,
          size: input.size,
          facilities: input.facilities,
          price: toDecimal(input.price),
          image: input.image ?? null,
        },
        include: roomTypeInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "CREATE_ROOM_TYPE",
        description: `Tipe kamar ${roomType.name} berhasil ditambahkan.`,
        entity: "room_type",
        entityId: roomType.id,
      });

      return roomType;
    });
  } catch (error) {
    if (isUniqueNameError(error)) {
      throw ApiError.conflict(duplicateNameMessage);
    }
    throw error;
  }
}

export async function updateRoomType(
  id: string,
  input: RoomTypeInput,
  actorId: string,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.roomType.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!existing) {
        throw ApiError.notFound("Tipe kamar tidak ditemukan.");
      }

      await assertNameAvailable(tx, input.name, id);

      const roomType = await tx.roomType.update({
        where: { id },
        data: {
          name: input.name,
          description: input.description ?? null,
          capacity: input.capacity,
          size: input.size,
          facilities: input.facilities,
          price: toDecimal(input.price),
          image: input.image ?? null,
        },
        include: roomTypeInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "UPDATE_ROOM_TYPE",
        description: `Tipe kamar ${roomType.name} berhasil diperbarui.`,
        entity: "room_type",
        entityId: roomType.id,
      });

      return roomType;
    });
  } catch (error) {
    if (isUniqueNameError(error)) {
      throw ApiError.conflict(duplicateNameMessage);
    }

    if (isRecordNotFoundError(error)) {
      throw ApiError.notFound("Tipe kamar tidak ditemukan.");
    }

    throw error;
  }
}

export async function updateRoomTypeStatus(
  id: string,
  isActive: boolean,
  actorId: string,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.roomType.findUnique({
        where: { id },
        select: { id: true, name: true },
      });

      if (!existing) {
        throw ApiError.notFound("Tipe kamar tidak ditemukan.");
      }

      const roomType = await tx.roomType.update({
        where: { id },
        data: { isActive },
        include: roomTypeInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: isActive ? "ACTIVATE_ROOM_TYPE" : "DEACTIVATE_ROOM_TYPE",
        description: isActive
          ? `Tipe kamar ${roomType.name} diaktifkan.`
          : `Tipe kamar ${roomType.name} dinonaktifkan.`,
        entity: "room_type",
        entityId: roomType.id,
      });

      return roomType;
    });
  } catch (error) {
    if (isRecordNotFoundError(error)) {
      throw ApiError.notFound("Tipe kamar tidak ditemukan.");
    }

    throw error;
  }
}

export async function deleteRoomType(id: string, actorId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const roomType = await tx.roomType.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          _count: { select: { rooms: true } },
        },
      });

      if (!roomType) {
        throw ApiError.notFound("Tipe kamar tidak ditemukan.");
      }

      if (roomType._count.rooms > 0) {
        throw ApiError.conflict(
          `Tipe kamar ${roomType.name} tidak dapat dihapus karena masih digunakan oleh ${roomType._count.rooms} kamar. Hapus atau pindahkan kamar tersebut terlebih dahulu.`,
        );
      }

      await tx.roomType.delete({ where: { id } });

      await recordActivity(tx, {
        userId: actorId,
        action: "DELETE_ROOM_TYPE",
        description: `Tipe kamar ${roomType.name} dihapus permanen.`,
        entity: "room_type",
        entityId: roomType.id,
      });

      return { id: roomType.id, name: roomType.name };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2003") {
        throw ApiError.conflict(
          "Tipe kamar tidak dapat dihapus karena masih digunakan oleh data kamar.",
        );
      }

      if (error.code === "P2025") {
        throw ApiError.notFound("Tipe kamar tidak ditemukan.");
      }
    }

    throw error;
  }
}
