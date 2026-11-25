import { randomBytes } from "node:crypto";

import { Prisma } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity-log.js";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../utils/api-error.js";
import { processCheckIn, processCheckOut } from "../check-in-out/check-in-out.service.js";
import type {
  CreateReservationInput,
  ListReservationsQuery,
  UpdateReservationInput,
  UpdateReservationStatusInput,
} from "./reservation.schema.js";

const DAY_IN_MS = 24 * 60 * 60 * 1_000;
const MAX_TRANSACTION_ATTEMPTS = 3;

const reservationSummaryInclude = {
  guest: true,
  room: {
    include: {
      roomType: true,
    },
  },
  creator: {
    select: { id: true, name: true, role: true },
  },
  _count: {
    select: {
      payments: true,
      additionalCharges: true,
    },
  },
} satisfies Prisma.ReservationInclude;

const reservationDetailInclude = {
  guest: true,
  room: {
    include: {
      roomType: true,
    },
  },
  creator: {
    select: { id: true, name: true, role: true },
  },
  payments: {
    orderBy: { paymentDate: "desc" },
    include: {
      creator: { select: { id: true, name: true, role: true } },
    },
  },
  additionalCharges: {
    orderBy: { createdAt: "asc" },
  },
  invoice: true,
} satisfies Prisma.ReservationInclude;

function toDateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}

function createReservationCode() {
  const datePart = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();

  return `RSV-${datePart}-${randomPart}`;
}

function formatUniqueTarget(error: Prisma.PrismaClientKnownRequestError) {
  const target = error.meta?.target;
  return Array.isArray(target) ? target.join(",") : String(target ?? "");
}

function collectErrorText(value: unknown, depth = 0): string[] {
  if (value === null || value === undefined || depth > 5) {
    return [];
  }

  if (typeof value === "string" || typeof value === "number") {
    return [String(value)];
  }

  if (value instanceof Error) {
    return [
      value.message,
      ...collectErrorText(
        (value as Error & { cause?: unknown }).cause,
        depth + 1,
      ),
    ];
  }

  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>).flatMap((entry) =>
      collectErrorText(entry, depth + 1),
    );
  }

  return [];
}

function errorDetails(error: Prisma.PrismaClientKnownRequestError) {
  return [
    error.message,
    ...collectErrorText(error.meta),
    ...collectErrorText((error as { cause?: unknown }).cause),
  ]
    .join(" ")
    .toLowerCase();
}

function isOverlapConstraintError(
  error: Prisma.PrismaClientKnownRequestError,
) {
  const details = errorDetails(error);

  return (
    details.includes("reservations_no_active_room_overlap") ||
    details.includes("23p01") ||
    details.includes("conflicting key value violates exclusion")
  );
}

function isCapacityConstraintError(
  error: Prisma.PrismaClientKnownRequestError,
) {
  const details = errorDetails(error);

  return (
    details.includes("reservations_capacity_check") ||
    details.includes("melebihi kapasitas")
  );
}

export async function listReservations(query: ListReservationsQuery) {
  const whereConditions: Prisma.ReservationWhereInput[] = [];

  if (query.q) {
    const rawSearch = query.q;
    const phoneSearch = rawSearch.replace(/[\s().-]/g, "");

    whereConditions.push({
      OR: [
        { reservationCode: { contains: rawSearch, mode: "insensitive" } },
        { guest: { fullName: { contains: rawSearch, mode: "insensitive" } } },
        { guest: { email: { contains: rawSearch, mode: "insensitive" } } },
        { room: { roomNumber: { contains: rawSearch, mode: "insensitive" } } },
        ...(phoneSearch ? [{ guest: { phone: { contains: phoneSearch } } }] : []),
      ],
    });
  }

  if (query.status) {
    whereConditions.push({ status: query.status });
  }

  if (query.roomId) {
    whereConditions.push({ roomId: query.roomId });
  }

  if (query.roomTypeId) {
    whereConditions.push({ room: { roomTypeId: query.roomTypeId } });
  }

  if (query.guestId) {
    whereConditions.push({ guestId: query.guestId });
  }

  if (query.startDate && query.endDate) {
    whereConditions.push({
      checkInDate: { lt: query.endDate },
      checkOutDate: { gt: query.startDate },
    });
  } else if (query.startDate) {
    whereConditions.push({
      checkOutDate: { gt: query.startDate },
    });
  } else if (query.endDate) {
    whereConditions.push({
      checkInDate: { lt: query.endDate },
    });
  }

  const where: Prisma.ReservationWhereInput =
    whereConditions.length > 0 ? { AND: whereConditions } : {};

  const [reservations, total] = await Promise.all([
    prisma.reservation.findMany({
      where,
      include: reservationSummaryInclude,
      orderBy: [{ checkInDate: "desc" }, { createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.reservation.count({ where }),
  ]);

  return {
    reservations,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getReservation(id: string) {
  const reservation = await prisma.reservation.findUnique({
    where: { id },
    include: reservationDetailInclude,
  });

  if (!reservation) {
    throw ApiError.notFound("Reservasi tidak ditemukan.");
  }

  return reservation;
}

async function createReservationInTransaction(
  input: CreateReservationInput,
  createdBy: string,
) {
  const numberOfNights = Math.round(
    (input.checkOutDate.getTime() - input.checkInDate.getTime()) / DAY_IN_MS,
  );

  return prisma.$transaction(
    async (tx) => {
      const guest = await tx.guest.findUnique({
        where: { id: input.guestId },
      });

      if (!guest) {
        throw ApiError.notFound("Tamu tidak ditemukan.");
      }

      const creator = await tx.user.findFirst({
        where: { id: createdBy, isActive: true },
      });

      if (!creator) {
        throw ApiError.badRequest(
          "Pengguna pembuat reservasi tidak ditemukan atau tidak aktif.",
        );
      }

      const room = await tx.room.findFirst({
        where: {
          id: input.roomId,
          roomType: { isActive: true },
        },
        include: { roomType: true },
      });

      if (!room) {
        throw ApiError.badRequest(
          "Kamar tidak ditemukan atau tipe kamarnya tidak aktif.",
        );
      }

      if (room.status !== "AVAILABLE") {
        const reasons = {
          OCCUPIED: "sedang ditempati",
          CLEANING: "sedang dibersihkan",
          MAINTENANCE: "sedang dalam perawatan",
        } as const;

        throw ApiError.badRequest(
          `Kamar ${room.roomNumber} ${reasons[room.status]} dan belum dapat dipakai untuk reservasi baru.`,
        );
      }

      if (input.numberOfGuests > room.roomType.capacity) {
        throw ApiError.badRequest(
          `Jumlah tamu ${input.numberOfGuests} melebihi kapasitas kamar ${room.roomType.capacity}.`,
        );
      }

      const conflict = await tx.reservation.findFirst({
        where: {
          roomId: room.id,
          status: { not: "CANCELLED" },
          checkInDate: { lt: input.checkOutDate },
          checkOutDate: { gt: input.checkInDate },
        },
        select: {
          reservationCode: true,
          checkInDate: true,
          checkOutDate: true,
        },
        orderBy: { checkInDate: "asc" },
      });

      if (conflict) {
        throw ApiError.conflict(
          `Kamar ${room.roomNumber} sudah dipesan oleh reservasi ${conflict.reservationCode} pada ${toDateOnly(conflict.checkInDate)} sampai ${toDateOnly(conflict.checkOutDate)}.`,
        );
      }

      const roomPrice = room.roomType.price;
      const subtotal = roomPrice.mul(numberOfNights);
      const discount = new Prisma.Decimal(input.discount.toFixed(2));
      const tax = new Prisma.Decimal(input.tax.toFixed(2));
      const totalAmount = subtotal.sub(discount).add(tax);

      if (totalAmount.lessThan(0)) {
        throw ApiError.badRequest("Diskon melebihi nilai subtotal dan pajak.");
      }

      const reservation = await tx.reservation.create({
        data: {
          reservationCode: createReservationCode(),
          guestId: guest.id,
          roomId: room.id,
          checkInDate: input.checkInDate,
          checkOutDate: input.checkOutDate,
          numberOfGuests: input.numberOfGuests,
          numberOfNights,
          roomPrice,
          subtotal,
          discount,
          tax,
          totalAmount,
          paidAmount: 0,
          remainingAmount: totalAmount,
          status: "PENDING",
          notes: input.notes,
          createdBy: creator.id,
        },
        include: reservationDetailInclude,
      });

      await recordActivity(tx, {
        userId: creator.id,
        action: "CREATE_RESERVATION",
        description: `Reservasi ${reservation.reservationCode} dibuat untuk ${guest.fullName}.`,
        entity: "reservation",
        entityId: reservation.id,
      });

      return reservation;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 15_000,
    },
  );
}

export async function createReservation(
  input: CreateReservationInput,
  createdBy: string,
) {
  for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt++) {
    try {
      return await createReservationInTransaction(input, createdBy);
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
        throw error;
      }

      if (error.code === "P2034") {
        if (attempt < MAX_TRANSACTION_ATTEMPTS) {
          continue;
        }
        throw ApiError.conflict(
          "Terjadi konflik transaksi. Silakan ulangi pembuatan reservasi.",
        );
      }

      if (error.code === "P2002") {
        const target = formatUniqueTarget(error);

        if (
          target.toLowerCase().includes("reservation_code") ||
          target.toLowerCase().includes("reservationcode")
        ) {
          if (attempt < MAX_TRANSACTION_ATTEMPTS) {
            continue;
          }
          throw ApiError.conflict(
            "Gagal membuat kode reservasi yang unik. Silakan ulangi.",
          );
        }

        throw ApiError.conflict("Data reservasi melanggar constraint unik.");
      }

      const isAdapterDatabaseError =
        error.code === "P2004" || error.code === "P2039";

      if (isAdapterDatabaseError && isOverlapConstraintError(error)) {
        throw ApiError.conflict(
          "Kamar sudah dipesan pada rentang tanggal tersebut.",
        );
      }

      if (isAdapterDatabaseError && isCapacityConstraintError(error)) {
        throw ApiError.badRequest("Jumlah tamu melebihi kapasitas kamar.");
      }

      throw error;
    }
  }

  throw ApiError.conflict(
    "Reservasi tidak dapat diproses karena konflik transaksi.",
  );
}

async function updateReservationInTransaction(
  id: string,
  input: UpdateReservationInput,
  actorId: string,
) {
  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.reservation.findUnique({
        where: { id },
        include: {
          room: { include: { roomType: true } },
          guest: true,
        },
      });

      if (!existing) {
        throw ApiError.notFound("Reservasi tidak ditemukan.");
      }

      if (existing.status === "CHECKED_OUT" || existing.status === "CANCELLED") {
        throw ApiError.badRequest(
          `Reservasi dengan status ${existing.status} tidak dapat diubah lagi.`,
        );
      }

      const checkInDate = input.checkInDate ?? existing.checkInDate;
      const checkOutDate = input.checkOutDate ?? existing.checkOutDate;

      if (checkOutDate <= checkInDate) {
        throw ApiError.badRequest(
          "Tanggal check-out harus setelah tanggal check-in.",
        );
      }

      const numberOfNights = Math.round(
        (checkOutDate.getTime() - checkInDate.getTime()) / DAY_IN_MS,
      );

      if (numberOfNights < 1) {
        throw ApiError.badRequest("Jumlah malam menginap minimal 1 malam.");
      }

      const targetRoomId = input.roomId ?? existing.roomId;
      const targetRoom = await tx.room.findFirst({
        where: {
          id: targetRoomId,
          roomType: { isActive: true },
        },
        include: { roomType: true },
      });

      if (!targetRoom) {
        throw ApiError.badRequest(
          "Kamar yang dipilih tidak ditemukan atau tipe kamarnya tidak aktif.",
        );
      }

      // Jika berpindah kamar fisik, pastikan kamar tujuan dalam status AVAILABLE
      if (targetRoom.id !== existing.roomId && targetRoom.status !== "AVAILABLE") {
        const reasons = {
          OCCUPIED: "sedang ditempati",
          CLEANING: "sedang dibersihkan",
          MAINTENANCE: "sedang dalam perawatan",
        } as const;

        throw ApiError.badRequest(
          `Kamar ${targetRoom.roomNumber} ${reasons[targetRoom.status]} dan tidak dapat dipilih.`,
        );
      }

      const numberOfGuests = input.numberOfGuests ?? existing.numberOfGuests;
      if (numberOfGuests > targetRoom.roomType.capacity) {
        throw ApiError.badRequest(
          `Jumlah tamu ${numberOfGuests} melebihi kapasitas kamar ${targetRoom.roomType.capacity}.`,
        );
      }

      const conflict = await tx.reservation.findFirst({
        where: {
          id: { not: existing.id },
          roomId: targetRoom.id,
          status: { not: "CANCELLED" },
          checkInDate: { lt: checkOutDate },
          checkOutDate: { gt: checkInDate },
        },
        select: {
          reservationCode: true,
          checkInDate: true,
          checkOutDate: true,
        },
        orderBy: { checkInDate: "asc" },
      });

      if (conflict) {
        throw ApiError.conflict(
          `Kamar ${targetRoom.roomNumber} sudah dipesan oleh reservasi ${conflict.reservationCode} pada ${toDateOnly(conflict.checkInDate)} sampai ${toDateOnly(conflict.checkOutDate)}.`,
        );
      }

      // Jika ganti kamar dan beda tipe kamar, pakai harga tipe kamar baru.
      // Jika tetap pada tipe kamar yang sama, gunakan harga snapshot sebelumnya.
      const roomPrice =
        targetRoom.roomTypeId !== existing.room.roomTypeId
          ? targetRoom.roomType.price
          : existing.roomPrice;

      const subtotal = roomPrice.mul(numberOfNights);
      const discount =
        input.discount !== undefined
          ? new Prisma.Decimal(input.discount.toFixed(2))
          : existing.discount;
      const tax =
        input.tax !== undefined
          ? new Prisma.Decimal(input.tax.toFixed(2))
          : existing.tax;
      const totalAmount = subtotal
        .sub(discount)
        .add(tax)
        .add(existing.additionalChargesTotal);

      if (totalAmount.lessThan(0)) {
        throw ApiError.badRequest("Diskon melebihi nilai subtotal dan pajak.");
      }

      if (totalAmount.lessThan(existing.paidAmount)) {
        throw ApiError.badRequest(
          `Total tagihan baru (${totalAmount.toString()}) tidak boleh lebih kecil dari jumlah yang sudah dibayar (${existing.paidAmount.toString()}).`,
        );
      }

      const remainingAmount = totalAmount.sub(existing.paidAmount);

      const updated = await tx.reservation.update({
        where: { id: existing.id },
        data: {
          roomId: targetRoom.id,
          checkInDate,
          checkOutDate,
          numberOfGuests,
          numberOfNights,
          roomPrice,
          subtotal,
          discount,
          tax,
          totalAmount,
          remainingAmount,
          notes: input.notes !== undefined ? input.notes : existing.notes,
        },
        include: reservationDetailInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "UPDATE_RESERVATION",
        description: `Reservasi ${updated.reservationCode} diperbarui.`,
        entity: "reservation",
        entityId: updated.id,
      });

      return updated;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 15_000,
    },
  );
}

export async function updateReservation(
  id: string,
  input: UpdateReservationInput,
  actorId: string,
) {
  for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt++) {
    try {
      return await updateReservationInTransaction(id, input, actorId);
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
        throw error;
      }

      if (error.code === "P2034") {
        if (attempt < MAX_TRANSACTION_ATTEMPTS) {
          continue;
        }
        throw ApiError.conflict(
          "Terjadi konflik transaksi saat memperbarui reservasi. Silakan coba lagi.",
        );
      }

      const isAdapterDatabaseError =
        error.code === "P2004" || error.code === "P2039";

      if (isAdapterDatabaseError && isOverlapConstraintError(error)) {
        throw ApiError.conflict(
          "Kamar sudah dipesan pada rentang tanggal tersebut.",
        );
      }

      if (isAdapterDatabaseError && isCapacityConstraintError(error)) {
        throw ApiError.badRequest("Jumlah tamu melebihi kapasitas kamar.");
      }

      throw error;
    }
  }

  throw ApiError.conflict(
    "Pembaruan reservasi tidak dapat diproses karena konflik transaksi.",
  );
}

export async function updateReservationStatus(
  id: string,
  input: UpdateReservationStatusInput,
  actorId: string,
) {
  const [actor, existing] = await Promise.all([
    prisma.user.findFirst({
      where: { id: actorId, isActive: true },
      select: { id: true, name: true, role: true },
    }),
    prisma.reservation.findUnique({ where: { id } }),
  ]);

  if (!actor) {
    throw ApiError.badRequest(
      "Pengguna yang memproses perubahan status tidak ditemukan atau tidak aktif.",
    );
  }

  if (!existing) {
    throw ApiError.notFound("Reservasi tidak ditemukan.");
  }

  if (existing.status === input.status) {
    if (input.notes) {
      return prisma.reservation.update({
        where: { id },
        data: {
          notes: existing.notes
            ? `${existing.notes}\n[Catatan Status]: ${input.notes}`
            : input.notes,
        },
        include: reservationDetailInclude,
      });
    }
    return getReservation(id);
  }

  // Perubahan status operasional harus melewati proses yang sama dengan
  // endpoint check-in/check-out agar kamar, waktu, petugas, dan tagihan
  // tidak pernah terlewat. Ini menjaga kompatibilitas tombol status lama.
  if (input.status === "CHECKED_IN") {
    return processCheckIn(
      id,
      { overrideEarlyCheckIn: false, notes: input.notes },
      actor,
    );
  }

  if (input.status === "CHECKED_OUT") {
    return processCheckOut(
      id,
      {
        additionalCharges: [],
        roomStatusAfter: "CLEANING",
        overrideUnpaid: false,
        notes: input.notes,
      },
      actor,
    );
  }

  return prisma.$transaction(
    async (tx) => {
      const current = await tx.reservation.findUnique({
        where: { id },
      });

      if (!current) {
        throw ApiError.notFound("Reservasi tidak ditemukan.");
      }

      if (current.status === input.status) {
        if (input.notes) {
          return tx.reservation.update({
            where: { id },
            data: {
              notes: current.notes
                ? `${current.notes}\n[Catatan Status]: ${input.notes}`
                : input.notes,
            },
            include: reservationDetailInclude,
          });
        }
        return getReservation(id);
      }

      if (current.status === "CANCELLED") {
        throw ApiError.badRequest(
          "Reservasi yang sudah dibatalkan tidak dapat diaktifkan kembali.",
        );
      }

      if (current.status === "CHECKED_OUT") {
        throw ApiError.badRequest(
          "Reservasi yang sudah selesai (CHECKED_OUT) tidak dapat diubah statusnya.",
        );
      }

      const validTransitions: Record<string, string[]> = {
        PENDING: ["CONFIRMED", "CANCELLED"],
        CONFIRMED: ["PENDING", "CANCELLED"],
        CHECKED_IN: [],
        CHECKED_OUT: [],
      };

      const allowedNext = validTransitions[current.status] ?? [];
      if (!allowedNext.includes(input.status)) {
        throw ApiError.badRequest(
          `Transisi status dari ${current.status} ke ${input.status} tidak diizinkan.`,
        );
      }

      const noteSuffix = input.notes
        ? `\n[Status ${input.status}]: ${input.notes}`
        : "";
      const updatedNotes = current.notes
        ? `${current.notes}${noteSuffix}`
        : input.notes ?? null;

      const updated = await tx.reservation.update({
        where: { id },
        data: {
          status: input.status,
          notes: updatedNotes,
        },
        include: reservationDetailInclude,
      });

      const action =
        input.status === "CANCELLED"
          ? "CANCEL_RESERVATION"
          : "UPDATE_RESERVATION_STATUS";

      await recordActivity(tx, {
        userId: actor.id,
        action,
        description: `Status reservasi ${updated.reservationCode} diubah dari ${current.status} menjadi ${input.status}.`,
        entity: "reservation",
        entityId: updated.id,
      });

      return updated;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 15_000,
    },
  );
}

export async function deleteReservation(id: string, actorId: string) {
  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.reservation.findUnique({
        where: { id },
        include: {
          _count: {
            select: {
              payments: true,
              additionalCharges: true,
            },
          },
          invoice: true,
        },
      });

      if (!existing) {
        throw ApiError.notFound("Reservasi tidak ditemukan.");
      }

      if (existing.status !== "PENDING") {
        throw ApiError.badRequest(
          `Hanya reservasi berstatus PENDING yang dapat dihapus. Status saat ini adalah ${existing.status}. Gunakan pembatalan status (CANCELLED) untuk membatalkan reservasi aktif.`,
        );
      }

      if (
        existing._count.payments > 0 ||
        existing._count.additionalCharges > 0 ||
        existing.invoice !== null ||
        existing.paidAmount.greaterThan(0)
      ) {
        throw ApiError.badRequest(
          "Reservasi tidak dapat dihapus karena memiliki riwayat pembayaran, biaya tambahan, atau invoice. Gunakan pembatalan status (CANCELLED).",
        );
      }

      const deleted = await tx.reservation.delete({
        where: { id },
        include: reservationDetailInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "DELETE_RESERVATION",
        description: `Reservasi ${deleted.reservationCode} dihapus permanen oleh admin.`,
        entity: "reservation",
        entityId: deleted.id,
      });

      return deleted;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 15_000,
    },
  );
}
