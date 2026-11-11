import { Prisma } from "../../generated/prisma/client.js";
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

async function assertNameAvailable(name: string, excludeId?: string) {
  const existing = await prisma.roomType.findFirst({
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

export function listRoomTypes(query: ListRoomTypesQuery) {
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

  return prisma.roomType.findMany({
    where,
    include: roomTypeInclude,
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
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

export async function createRoomType(input: RoomTypeInput) {
  await assertNameAvailable(input.name);

  try {
    return await prisma.roomType.create({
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
  } catch (error) {
    if (isUniqueNameError(error)) {
      throw ApiError.conflict(duplicateNameMessage);
    }
    throw error;
  }
}

export async function updateRoomType(id: string, input: RoomTypeInput) {
  await getRoomType(id);
  await assertNameAvailable(input.name, id);

  try {
    return await prisma.roomType.update({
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
  } catch (error) {
    if (isUniqueNameError(error)) {
      throw ApiError.conflict(duplicateNameMessage);
    }
    throw error;
  }
}

export async function updateRoomTypeStatus(id: string, isActive: boolean) {
  await getRoomType(id);

  return prisma.roomType.update({
    where: { id },
    data: { isActive },
    include: roomTypeInclude,
  });
}
