import { Prisma } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity-log.js";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../utils/api-error.js";
import type { GuestInput, ListGuestsQuery } from "./guest.schema.js";

const guestInclude = {
  _count: { select: { reservations: true } },
} satisfies Prisma.GuestInclude;

const duplicateIdentityMessage =
  "Nomor identitas sudah digunakan oleh tamu lain. Periksa kembali data tamu.";

function isUniqueConstraintError(error: unknown) {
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

async function assertIdentityAvailable(
  tx: Prisma.TransactionClient,
  identityNumber: string | null | undefined,
  excludeId?: string,
) {
  if (!identityNumber) {
    return;
  }

  const existing = await tx.guest.findFirst({
    where: {
      identityNumber: { equals: identityNumber, mode: "insensitive" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });

  if (existing) {
    throw ApiError.conflict(duplicateIdentityMessage);
  }
}

export async function listGuests(query: ListGuestsQuery) {
  const searchConditions: Prisma.GuestWhereInput[] = [];

  if (query.q) {
    searchConditions.push(
      { fullName: { contains: query.q, mode: "insensitive" } },
      { email: { contains: query.q, mode: "insensitive" } },
      { phone: { contains: query.q, mode: "insensitive" } },
      { identityNumber: { contains: query.q, mode: "insensitive" } },
    );

    // Nomor telepon disimpan tanpa spasi/tanda hubung. Bila pengguna mencari
    // dengan format tersebut, tetap cocokkan versi angka saja.
    const phoneQuery = query.q.replace(/[\s().-]/g, "");

    if (phoneQuery && phoneQuery !== query.q) {
      searchConditions.push({ phone: { contains: phoneQuery } });
    }
  }

  const where: Prisma.GuestWhereInput =
    searchConditions.length > 0 ? { OR: searchConditions } : {};

  const [guests, total] = await Promise.all([
    prisma.guest.findMany({
      where,
      include: guestInclude,
      orderBy: [{ fullName: "asc" }, { createdAt: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.guest.count({ where }),
  ]);

  return {
    guests,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getGuest(id: string) {
  const guest = await prisma.guest.findUnique({
    where: { id },
    include: guestInclude,
  });

  if (!guest) {
    throw ApiError.notFound("Tamu tidak ditemukan.");
  }

  return guest;
}

export async function createGuest(input: GuestInput, actorId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      await assertIdentityAvailable(tx, input.identityNumber);

      const guest = await tx.guest.create({
        data: {
          fullName: input.fullName,
          email: input.email ?? null,
          phone: input.phone,
          identityNumber: input.identityNumber ?? null,
          address: input.address ?? null,
        },
        include: guestInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "CREATE_GUEST",
        description: `Tamu ${guest.fullName} berhasil ditambahkan.`,
        entity: "guest",
        entityId: guest.id,
      });

      return guest;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw ApiError.conflict(duplicateIdentityMessage);
    }
    throw error;
  }
}

export async function updateGuest(
  id: string,
  input: GuestInput,
  actorId: string,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const existing = await tx.guest.findUnique({
        where: { id },
        select: { id: true },
      });

      if (!existing) {
        throw ApiError.notFound("Tamu tidak ditemukan.");
      }

      await assertIdentityAvailable(tx, input.identityNumber, id);

      const guest = await tx.guest.update({
        where: { id },
        data: {
          fullName: input.fullName,
          email: input.email ?? null,
          phone: input.phone,
          identityNumber: input.identityNumber ?? null,
          address: input.address ?? null,
        },
        include: guestInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "UPDATE_GUEST",
        description: `Data tamu ${guest.fullName} berhasil diperbarui.`,
        entity: "guest",
        entityId: guest.id,
      });

      return guest;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw ApiError.conflict(duplicateIdentityMessage);
    }

    if (isRecordNotFoundError(error)) {
      throw ApiError.notFound("Tamu tidak ditemukan.");
    }

    throw error;
  }
}

export async function deleteGuest(id: string, actorId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const guest = await tx.guest.findUnique({
        where: { id },
        select: {
          id: true,
          fullName: true,
          _count: { select: { reservations: true } },
        },
      });

      if (!guest) {
        throw ApiError.notFound("Tamu tidak ditemukan.");
      }

      if (guest._count.reservations > 0) {
        throw ApiError.conflict(
          `Tamu ${guest.fullName} tidak dapat dihapus karena masih memiliki ${guest._count.reservations} riwayat reservasi.`,
        );
      }

      await tx.guest.delete({ where: { id } });

      await recordActivity(tx, {
        userId: actorId,
        action: "DELETE_GUEST",
        description: `Tamu ${guest.fullName} dihapus permanen.`,
        entity: "guest",
        entityId: guest.id,
      });

      return { id: guest.id, fullName: guest.fullName };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2003") {
        throw ApiError.conflict(
          "Tamu tidak dapat dihapus karena masih memiliki riwayat reservasi.",
        );
      }

      if (error.code === "P2025") {
        throw ApiError.notFound("Tamu tidak ditemukan.");
      }
    }

    throw error;
  }
}
