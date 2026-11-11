import { randomBytes } from "node:crypto";

import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../utils/api-error.js";
import type { CreateReservationInput } from "./reservation.schema.js";

const DAY_IN_MS = 24 * 60 * 60 * 1_000;
const MAX_TRANSACTION_ATTEMPTS = 3;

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
  // Prisma 7 dengan driver adapter membungkus error PostgreSQL sebagai P2039.
  // Pesan asli (kode 23P01/23514) berada di error.meta atau rantai cause.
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

async function createReservationInTransaction(
  input: CreateReservationInput,
  createdBy: string,
) {
  const numberOfNights = Math.round(
    (input.checkOutDate.getTime() - input.checkInDate.getTime()) / DAY_IN_MS,
  );

  return prisma.$transaction(
    async (tx) => {
      // Kueri dijalankan berurutan karena satu transaksi memakai satu koneksi.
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

      // Status fisik kamar diperiksa terpisah dari ketersediaan tanggal.
      // Reservasi baru hanya boleh dibuat untuk kamar yang siap dipakai.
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
        include: {
          guest: true,
          room: { include: { roomType: true } },
          creator: {
            select: { id: true, name: true, role: true },
          },
        },
      });

      await tx.activityLog.create({
        data: {
          userId: creator.id,
          action: "CREATE_RESERVATION",
          description: `Reservasi ${reservation.reservationCode} dibuat untuk ${guest.fullName}.`,
          entity: "reservation",
          entityId: reservation.id,
        },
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

/**
 * Membuat reservasi untuk satu kamar.
 *
 * Double booking dicegah berlapis:
 * 1. pre-check overlap di dalam transaksi, mengecualikan status CANCELLED;
 * 2. transaksi Serializable;
 * 3. exclusion constraint PostgreSQL pada (room_id, daterange) untuk
 *    reservasi aktif, sehingga dua request bersamaan tetap aman.
 */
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

      // P2004 (engine lama) dan P2039 (driver adapter Prisma 7) sama-sama
      // mewakili error database yang tidak dipetakan otomatis oleh Prisma.
      const isAdapterDatabaseError =
        error.code === "P2004" || error.code === "P2039";

      if (isAdapterDatabaseError && isOverlapConstraintError(error)) {
        throw ApiError.conflict(
          "Kamar sudah dipesan pada rentang tanggal tersebut.",
        );
      }

      if (isAdapterDatabaseError && isCapacityConstraintError(error)) {
        throw ApiError.badRequest(
          "Jumlah tamu melebihi kapasitas kamar.",
        );
      }

      throw error;
    }
  }

  throw ApiError.conflict(
    "Reservasi tidak dapat diproses karena konflik transaksi.",
  );
}
