import { randomBytes } from "node:crypto";

import { Prisma } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity-log.js";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../utils/api-error.js";
import type {
  CreatePaymentInput,
  ListPaymentsQuery,
  UpdatePaymentStatusInput,
} from "./payment.schema.js";

const MAX_TRANSACTION_ATTEMPTS = 3;

const paymentSummaryInclude = {
  reservation: {
    select: {
      id: true,
      reservationCode: true,
      status: true,
      totalAmount: true,
      paidAmount: true,
      remainingAmount: true,
      guest: {
        select: {
          id: true,
          fullName: true,
          phone: true,
          email: true,
        },
      },
      room: {
        select: {
          id: true,
          roomNumber: true,
          roomType: {
            select: {
              name: true,
            },
          },
        },
      },
    },
  },
  creator: {
    select: {
      id: true,
      name: true,
      role: true,
    },
  },
} satisfies Prisma.PaymentInclude;

const paymentDetailInclude = {
  reservation: {
    include: {
      guest: true,
      room: {
        include: {
          roomType: true,
        },
      },
      creator: {
        select: {
          id: true,
          name: true,
          role: true,
        },
      },
    },
  },
  creator: {
    select: {
      id: true,
      name: true,
      role: true,
    },
  },
} satisfies Prisma.PaymentInclude;

function createPaymentCode() {
  const datePart = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const randomPart = randomBytes(3).toString("hex").toUpperCase();

  return `PAY-${datePart}-${randomPart}`;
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

function isPaymentLimitError(error: Prisma.PrismaClientKnownRequestError) {
  const details = errorDetails(error);
  return (
    details.includes("melebihi sisa tagihan") ||
    details.includes("payments_limit_check") ||
    details.includes("23514")
  );
}

function isCancelledReservationError(
  error: Prisma.PrismaClientKnownRequestError,
) {
  const details = errorDetails(error);
  return (
    details.includes("dibatalkan") ||
    details.includes("tidak boleh ditambahkan ke reservasi yang dibatalkan")
  );
}

export async function listPayments(query: ListPaymentsQuery) {
  const whereConditions: Prisma.PaymentWhereInput[] = [];

  if (query.q) {
    const rawSearch = query.q;
    const phoneSearch = rawSearch.replace(/[\s().-]/g, "");

    whereConditions.push({
      OR: [
        { paymentCode: { contains: rawSearch, mode: "insensitive" } },
        {
          reservation: {
            reservationCode: { contains: rawSearch, mode: "insensitive" },
          },
        },
        {
          reservation: {
            guest: { fullName: { contains: rawSearch, mode: "insensitive" } },
          },
        },
        ...(phoneSearch
          ? [
              {
                reservation: {
                  guest: { phone: { contains: phoneSearch } },
                },
              },
            ]
          : []),
      ],
    });
  }

  if (query.reservationId) {
    whereConditions.push({ reservationId: query.reservationId });
  }

  if (query.paymentMethod) {
    whereConditions.push({ paymentMethod: query.paymentMethod });
  }

  if (query.paymentType) {
    whereConditions.push({ paymentType: query.paymentType });
  }

  if (query.paymentStatus) {
    whereConditions.push({ paymentStatus: query.paymentStatus });
  }

  if (query.startDate && query.endDate) {
    whereConditions.push({
      paymentDate: {
        gte: new Date(query.startDate),
        lte: new Date(query.endDate),
      },
    });
  } else if (query.startDate) {
    whereConditions.push({
      paymentDate: { gte: new Date(query.startDate) },
    });
  } else if (query.endDate) {
    whereConditions.push({
      paymentDate: { lte: new Date(query.endDate) },
    });
  }

  const where: Prisma.PaymentWhereInput =
    whereConditions.length > 0 ? { AND: whereConditions } : {};

  const [payments, total] = await Promise.all([
    prisma.payment.findMany({
      where,
      include: paymentSummaryInclude,
      orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.payment.count({ where }),
  ]);

  return {
    payments,
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    },
  };
}

export async function getPayment(id: string) {
  const payment = await prisma.payment.findUnique({
    where: { id },
    include: paymentDetailInclude,
  });

  if (!payment) {
    throw ApiError.notFound("Pembayaran tidak ditemukan.");
  }

  return payment;
}

async function createPaymentInTransaction(
  input: CreatePaymentInput,
  actorId: string,
) {
  return prisma.$transaction(
    async (tx) => {
      const reservation = await tx.reservation.findUnique({
        where: { id: input.reservationId },
      });

      if (!reservation) {
        throw ApiError.notFound("Reservasi tidak ditemukan.");
      }

      if (reservation.status === "CANCELLED") {
        throw ApiError.badRequest(
          "Pembayaran tidak dapat diproses untuk reservasi yang sudah dibatalkan.",
        );
      }

      const amountDecimal = new Prisma.Decimal(input.amount.toFixed(2));

      // Validasi awal nominal terhadap sisa tagihan reservasi
      if (input.paymentStatus === "SUCCESS") {
        if (amountDecimal.greaterThan(reservation.remainingAmount)) {
          throw ApiError.badRequest(
            `Nominal pembayaran (Rp${amountDecimal.toString()}) melebihi sisa tagihan reservasi (Rp${reservation.remainingAmount.toString()}).`,
          );
        }
      }

      // Buat record pembayaran.
      // Trigger PostgreSQL `payments_limit_check` dan `payments_sync_totals`
      // otomatis menjaga konsistensi database dan mengupdate `paid_amount` serta `remaining_amount`!
      const payment = await tx.payment.create({
        data: {
          paymentCode: createPaymentCode(),
          reservationId: reservation.id,
          amount: amountDecimal,
          paymentMethod: input.paymentMethod,
          paymentType: input.paymentType,
          paymentStatus: input.paymentStatus,
          paymentDate: input.paymentDate
            ? new Date(input.paymentDate)
            : new Date(),
          notes: input.notes,
          createdBy: actorId,
        },
        include: paymentDetailInclude,
      });

      // Jika pembayaran berstatus SUCCESS dan reservasi sebelumnya PENDING,
      // otomatis konfirmasikan reservasi tersebut (CONFIRMED)
      if (
        input.paymentStatus === "SUCCESS" &&
        reservation.status === "PENDING"
      ) {
        await tx.reservation.update({
          where: { id: reservation.id },
          data: { status: "CONFIRMED" },
        });

        await recordActivity(tx, {
          userId: actorId,
          action: "UPDATE_RESERVATION_STATUS",
          description: `Status reservasi ${reservation.reservationCode} otomatis diubah ke CONFIRMED setelah pembayaran ${payment.paymentCode}.`,
          entity: "reservation",
          entityId: reservation.id,
        });
      }

      await recordActivity(tx, {
        userId: actorId,
        action: "CREATE_PAYMENT",
        description: `Pembayaran ${payment.paymentCode} sebesar Rp${amountDecimal.toString()} (${input.paymentMethod}/${input.paymentType}) dicatat untuk reservasi ${reservation.reservationCode}.`,
        entity: "payment",
        entityId: payment.id,
      });

      return payment;
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      maxWait: 5_000,
      timeout: 15_000,
    },
  );
}

export async function createPayment(
  input: CreatePaymentInput,
  actorId: string,
) {
  for (let attempt = 1; attempt <= MAX_TRANSACTION_ATTEMPTS; attempt++) {
    try {
      return await createPaymentInTransaction(input, actorId);
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
        throw error;
      }

      if (error.code === "P2034") {
        if (attempt < MAX_TRANSACTION_ATTEMPTS) {
          continue;
        }
        throw ApiError.conflict(
          "Terjadi konflik transaksi. Silakan ulangi proses pembayaran.",
        );
      }

      if (error.code === "P2002") {
        if (attempt < MAX_TRANSACTION_ATTEMPTS) {
          continue;
        }
        throw ApiError.conflict(
          "Gagal membuat kode pembayaran yang unik. Silakan ulangi.",
        );
      }

      const isAdapterDatabaseError =
        error.code === "P2004" || error.code === "P2039";

      if (isAdapterDatabaseError && isPaymentLimitError(error)) {
        throw ApiError.badRequest(
          "Pembayaran melebihi sisa tagihan reservasi.",
        );
      }

      if (isAdapterDatabaseError && isCancelledReservationError(error)) {
        throw ApiError.badRequest(
          "Pembayaran tidak boleh ditambahkan ke reservasi yang dibatalkan.",
        );
      }

      throw error;
    }
  }

  throw ApiError.conflict(
    "Pembayaran tidak dapat diproses karena konflik transaksi.",
  );
}

export async function updatePaymentStatus(
  id: string,
  input: UpdatePaymentStatusInput,
  actorId: string,
  userRole: string,
) {
  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.payment.findUnique({
        where: { id },
        include: { reservation: true },
      });

      if (!existing) {
        throw ApiError.notFound("Pembayaran tidak ditemukan.");
      }

      if (existing.paymentStatus === input.paymentStatus) {
        if (input.notes) {
          return tx.payment.update({
            where: { id },
            data: {
              notes: existing.notes
                ? `${existing.notes}\n[Catatan]: ${input.notes}`
                : input.notes,
            },
            include: paymentDetailInclude,
          });
        }
        return getPayment(id);
      }

      // Pembatalan (void) pembayaran SUCCESS hanya boleh oleh Admin
      if (existing.paymentStatus === "SUCCESS" && input.paymentStatus !== "SUCCESS") {
        if (userRole !== "ADMIN") {
          throw ApiError.forbidden(
            "Hanya Admin yang berhak membatalkan pembayaran yang sudah berstatus SUCCESS.",
          );
        }
        if (!input.notes) {
          throw ApiError.badRequest(
            "Alasan pembatalan/void pembayaran wajib disertakan pada catatan.",
          );
        }
      }

      // Jika mengubah dari PENDING/FAILED ke SUCCESS, validasi limit sisa tagihan
      if (input.paymentStatus === "SUCCESS") {
        if (existing.reservation.status === "CANCELLED") {
          throw ApiError.badRequest(
            "Pembayaran tidak dapat disukseskan untuk reservasi yang sudah dibatalkan.",
          );
        }

        if (existing.amount.greaterThan(existing.reservation.remainingAmount)) {
          throw ApiError.badRequest(
            `Nominal pembayaran (Rp${existing.amount.toString()}) melebihi sisa tagihan reservasi (Rp${existing.reservation.remainingAmount.toString()}).`,
          );
        }
      }

      const noteSuffix = input.notes
        ? `\n[Status ${input.paymentStatus}]: ${input.notes}`
        : "";
      const updatedNotes = existing.notes
        ? `${existing.notes}${noteSuffix}`
        : input.notes ?? null;

      // Update status pembayaran.
      // Trigger PostgreSQL `payments_sync_totals` otomatis menyinkronkan
      // `paid_amount` dan `remaining_amount` di tabel `reservations`!
      const updated = await tx.payment.update({
        where: { id },
        data: {
          paymentStatus: input.paymentStatus,
          notes: updatedNotes,
        },
        include: paymentDetailInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "UPDATE_PAYMENT_STATUS",
        description: `Status pembayaran ${updated.paymentCode} diubah dari ${existing.paymentStatus} menjadi ${input.paymentStatus}.`,
        entity: "payment",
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

export async function deletePayment(
  id: string,
  actorId: string,
  userRole: string,
) {
  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.payment.findUnique({
        where: { id },
      });

      if (!existing) {
        throw ApiError.notFound("Pembayaran tidak ditemukan.");
      }

      if (userRole !== "ADMIN") {
        throw ApiError.forbidden("Hanya Admin yang berhak menghapus pembayaran.");
      }

      if (existing.paymentStatus === "SUCCESS") {
        throw ApiError.badRequest(
          "Pembayaran dengan status SUCCESS tidak dapat dihapus untuk melindungi integritas transaksi keuangan. Silakan lakukan void dengan mengubah status ke FAILED.",
        );
      }

      const deleted = await tx.payment.delete({
        where: { id },
        include: paymentDetailInclude,
      });

      await recordActivity(tx, {
        userId: actorId,
        action: "DELETE_PAYMENT",
        description: `Pembayaran ${deleted.paymentCode} berstatus ${deleted.paymentStatus} dihapus permanen oleh admin.`,
        entity: "payment",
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

