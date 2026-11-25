import type { RoomStatus } from "../../generated/prisma/client.js";
import { Prisma } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity-log.js";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../utils/api-error.js";
import type {
  CreateRoomInput,
  ListRoomsQuery,
  UpdateRoomInput,
} from "./room.schema.js";

const roomInclude = {
  roomType: true,
  _count: { select: { reservations: true } },
} satisfies Prisma.RoomInclude;

const roomDetailInclude = {
  ...roomInclude,
  reservations: {
    orderBy: { createdAt: "desc" },
    take: 5,
    select: {
      id: true,
      reservationCode: true,
      checkInDate: true,
      checkOutDate: true,
      numberOfGuests: true,
      status: true,
      createdAt: true,
      guest: { select: { fullName: true } },
    },
  },
} satisfies Prisma.RoomInclude;

const roomStatusLabels: Record<RoomStatus, string> = {
  AVAILABLE: "tersedia",
  OCCUPIED: "sedang ditempati",
  CLEANING: "sedang dibersihkan",
  MAINTENANCE: "sedang dalam perawatan",
};

const roomNumberConflictMessage =
  "Nomor kamar sudah digunakan. Pilih nomor lain.";

function isUniqueRoomNumberError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function getAssignableRoomType(
  tx: Prisma.TransactionClient,
  roomTypeId: string,
  currentRoomTypeId?: string,
) {
  const roomType = await tx.roomType.findUnique({
    where: { id: roomTypeId },
    select: { id: true, isActive: true, name: true },
  });

  if (!roomType) {
    throw ApiError.notFound("Tipe kamar tidak ditemukan.");
  }

  if (!roomType.isActive && roomType.id !== currentRoomTypeId) {
    throw ApiError.badRequest(
      `Tipe kamar ${roomType.name} sedang nonaktif dan tidak dapat dipakai untuk kamar baru.`,
    );
  }

  return roomType;
}

export async function listRooms(query: ListRoomsQuery) {
  const where: Prisma.RoomWhereInput = {
    ...(query.roomTypeId ? { roomTypeId: query.roomTypeId } : {}),
    ...(query.floor ? { floor: query.floor } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.q
      ? {
          OR: [
            { roomNumber: { contains: query.q, mode: "insensitive" } },
            { description: { contains: query.q, mode: "insensitive" } },
            {
              roomType: {
                is: { name: { contains: query.q, mode: "insensitive" } },
              },
            },
          ],
        }
      : {}),
  };

  const [rooms, total, available, occupied, cleaning, maintenance, floors] =
    await Promise.all([
      prisma.room.findMany({
        where,
        include: roomInclude,
        orderBy: [{ floor: "asc" }, { roomNumber: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.room.count({ where }),
      prisma.room.count({ where: { status: "AVAILABLE" } }),
      prisma.room.count({ where: { status: "OCCUPIED" } }),
      prisma.room.count({ where: { status: "CLEANING" } }),
      prisma.room.count({ where: { status: "MAINTENANCE" } }),
      prisma.room.findMany({
        distinct: ["floor"],
        select: { floor: true },
        orderBy: { floor: "asc" },
      }),
    ]);

  const stats: Record<RoomStatus, number> = {
    AVAILABLE: available,
    OCCUPIED: occupied,
    CLEANING: cleaning,
    MAINTENANCE: maintenance,
  };

  return {
    rooms,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      stats: {
        total: Object.values(stats).reduce((sum, count) => sum + count, 0),
        ...stats,
      },
      floors: floors.map((entry) => entry.floor),
    },
  };
}

export async function getRoom(id: string) {
  const room = await prisma.room.findUnique({
    where: { id },
    include: roomDetailInclude,
  });

  if (!room) {
    throw ApiError.notFound("Kamar tidak ditemukan.");
  }

  return room;
}

export async function createRoom(input: CreateRoomInput, actorId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      await getAssignableRoomType(tx, input.roomTypeId);

      const room = await tx.room.create({
        data: {
          roomNumber: input.roomNumber,
          roomTypeId: input.roomTypeId,
          floor: input.floor,
          status: input.status,
          description: input.description ?? null,
        },
        include: roomInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "CREATE_ROOM",
        description: `Kamar ${room.roomNumber} berhasil ditambahkan.`,
        entity: "room",
        entityId: room.id,
      });

      return room;
    });
  } catch (error) {
    if (isUniqueRoomNumberError(error)) {
      throw ApiError.conflict(roomNumberConflictMessage);
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      throw ApiError.badRequest(
        "Tipe kamar tidak ditemukan. Pilih tipe kamar yang tersedia.",
      );
    }

    throw error;
  }
}

export async function updateRoom(
  id: string,
  input: UpdateRoomInput,
  actorId: string,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const currentRoom = await tx.room.findUnique({
        where: { id },
        select: { id: true, roomTypeId: true },
      });

      if (!currentRoom) {
        throw ApiError.notFound("Kamar tidak ditemukan.");
      }

      await getAssignableRoomType(
        tx,
        input.roomTypeId,
        currentRoom.roomTypeId,
      );

      const room = await tx.room.update({
        where: { id },
        data: {
          roomNumber: input.roomNumber,
          roomTypeId: input.roomTypeId,
          floor: input.floor,
          description: input.description ?? null,
        },
        include: roomInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "UPDATE_ROOM",
        description: `Kamar ${room.roomNumber} berhasil diperbarui.`,
        entity: "room",
        entityId: room.id,
      });

      return room;
    });
  } catch (error) {
    if (isUniqueRoomNumberError(error)) {
      throw ApiError.conflict(roomNumberConflictMessage);
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2003") {
        throw ApiError.badRequest(
          "Tipe kamar tidak ditemukan. Pilih tipe kamar yang tersedia.",
        );
      }

      if (error.code === "P2025") {
        throw ApiError.notFound("Kamar tidak ditemukan.");
      }
    }

    throw error;
  }
}

/**
 * Status kamar adalah status fisik, bukan ketersediaan berdasarkan tanggal.
 * Ketersediaan tanggal tetap dihitung dari irisan reservasi aktif.
 *
 * Bila kamar sedang CHECKED_IN, status tidak boleh diubah menjadi selain
 * OCCUPIED. Proses check-in/check-out di masa depan harus mengikuti aturan ini:
 * check-in -> OCCUPIED, check-out -> CLEANING, siap dijual -> AVAILABLE.
 */
export async function updateRoomStatus(
  id: string,
  status: RoomStatus,
  actorId: string,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const room = await tx.room.findUnique({
        where: { id },
        select: { id: true, roomNumber: true, status: true },
      });

      if (!room) {
        throw ApiError.notFound("Kamar tidak ditemukan.");
      }

      const activeStay = await tx.reservation.findFirst({
        where: { roomId: id, status: "CHECKED_IN" },
        select: { reservationCode: true },
      });

      if (activeStay && status !== "OCCUPIED") {
        throw ApiError.conflict(
          `Kamar ${room.roomNumber} sedang ditempati oleh reservasi ${activeStay.reservationCode}. Lakukan check-out sebelum mengubah status fisik kamar.`,
        );
      }

      const updatedRoom = await tx.room.update({
        where: { id },
        data: { status },
        include: roomInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "UPDATE_ROOM_STATUS",
        description: `Status kamar ${room.roomNumber} diubah dari ${room.status} menjadi ${status}.`,
        entity: "room",
        entityId: room.id,
      });

      return updatedRoom;
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw ApiError.notFound("Kamar tidak ditemukan.");
    }

    throw error;
  }
}

export async function deleteRoom(id: string, actorId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const room = await tx.room.findUnique({
        where: { id },
        select: {
          id: true,
          roomNumber: true,
          _count: { select: { reservations: true } },
        },
      });

      if (!room) {
        throw ApiError.notFound("Kamar tidak ditemukan.");
      }

      if (room._count.reservations > 0) {
        throw ApiError.conflict(
          `Kamar ${room.roomNumber} tidak dapat dihapus permanen karena memiliki ${room._count.reservations} riwayat reservasi. Gunakan status MAINTENANCE untuk menonaktifkannya.`,
        );
      }

      await tx.room.delete({ where: { id } });

      await recordActivity(tx, {
        userId: actorId,
        action: "DELETE_ROOM",
        description: `Kamar ${room.roomNumber} dihapus permanen.`,
        entity: "room",
        entityId: room.id,
      });

      return { id: room.id, roomNumber: room.roomNumber };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2003") {
        throw ApiError.conflict(
          "Kamar tidak dapat dihapus karena masih memiliki relasi data lain.",
        );
      }

      if (error.code === "P2025") {
        throw ApiError.notFound("Kamar tidak ditemukan.");
      }
    }

    throw error;
  }
}

export function statusDescription(status: RoomStatus) {
  return roomStatusLabels[status];
}
