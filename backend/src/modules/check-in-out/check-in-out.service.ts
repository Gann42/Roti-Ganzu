import { Prisma } from "../../generated/prisma/client.js";
import { recordActivity } from "../../lib/activity-log.js";
import { prisma } from "../../lib/prisma.js";
import { ApiError } from "../../utils/api-error.js";
import type {
  AddAdditionalChargesInput,
  CheckInInput,
  CheckOutInput,
  ListCheckInQuery,
  ListCheckOutQuery,
} from "./check-in-out.schema.js";

const HOTEL_TIME_ZONE = "Asia/Jakarta";
const ZERO = new Prisma.Decimal(0);

const userSummarySelect = {
  id: true,
  name: true,
  role: true,
} satisfies Prisma.UserSelect;

const reservationQueueInclude = {
  guest: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      email: true,
      identityNumber: true,
    },
  },
  room: {
    select: {
      id: true,
      roomNumber: true,
      floor: true,
      status: true,
      roomType: {
        select: {
          id: true,
          name: true,
          capacity: true,
          price: true,
        },
      },
    },
  },
  checkInByUser: {
    select: userSummarySelect,
  },
  checkOutByUser: {
    select: userSummarySelect,
  },
  payments: {
    orderBy: { paymentDate: "desc" },
    select: {
      id: true,
      paymentCode: true,
      amount: true,
      paymentMethod: true,
      paymentType: true,
      paymentStatus: true,
      paymentDate: true,
    },
  },
  additionalCharges: {
    orderBy: { createdAt: "asc" },
  },
  invoice: {
    select: {
      id: true,
      invoiceNumber: true,
      totalAmount: true,
      invoiceDate: true,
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
    select: userSummarySelect,
  },
  checkInByUser: {
    select: userSummarySelect,
  },
  checkOutByUser: {
    select: userSummarySelect,
  },
  payments: {
    orderBy: { paymentDate: "desc" },
    include: {
      creator: {
        select: userSummarySelect,
      },
    },
  },
  additionalCharges: {
    orderBy: { createdAt: "asc" },
  },
  invoice: true,
} satisfies Prisma.ReservationInclude;

type Actor = {
  id: string;
  name: string;
  role: string;
};

interface BillingReservation {
  status: string;
  subtotal: Prisma.Decimal;
  discount: Prisma.Decimal;
  tax: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
  additionalChargesTotal: Prisma.Decimal;
  additionalCharges: Array<{ totalPrice: Prisma.Decimal }>;
}

export interface BillingSummary {
  roomSubtotal: Prisma.Decimal;
  discount: Prisma.Decimal;
  tax: Prisma.Decimal;
  roomTotal: Prisma.Decimal;
  additionalChargesTotal: Prisma.Decimal;
  billedAdditionalChargesTotal: Prisma.Decimal;
  unbilledAdditionalChargesTotal: Prisma.Decimal;
  totalAmount: Prisma.Decimal;
  paidAmount: Prisma.Decimal;
  remainingAmount: Prisma.Decimal;
  overpaidAmount: Prisma.Decimal;
  isSettled: boolean;
  canCheckOut: boolean;
  requiresAdminOverride: boolean;
}

interface EligibilityBlocker {
  code: string;
  message: string;
  statusCode: number;
}

export interface CheckInEligibility {
  canCheckIn: boolean;
  blockers: EligibilityBlocker[];
  isEarlyCheckIn: boolean;
  isLateCheckIn: boolean;
  requiresEarlyCheckInApproval: boolean;
  hotelDate: string;
}

interface CheckInReservationShape {
  status: string;
  checkInDate: Date;
  checkOutDate: Date;
  room: {
    roomNumber: string;
    status: string;
  };
}

function formatTimestamp(date: Date = new Date()) {
  return date.toLocaleString("id-ID", {
    timeZone: HOTEL_TIME_ZONE,
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/**
 * Tanggal operasional hotel (Asia/Jakarta) dalam format YYYY-MM-DD.
 * Tidak memakai tanggal UTC agar check-in dini hari WIB tidak dianggap
 * sebagai hari sebelumnya.
 */
function getHotelDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: HOTEL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${value("year")}-${value("month")}-${value("day")}`;
}

function toDateOnlyString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function sumAdditionalCharges(
  charges: Array<{ totalPrice: Prisma.Decimal }>,
): Prisma.Decimal {
  return charges.reduce(
    (total, charge) => total.add(charge.totalPrice),
    new Prisma.Decimal(0),
  );
}

function buildBillingSummary(
  reservation: BillingReservation,
): BillingSummary {
  const roomTotal = reservation.subtotal
    .sub(reservation.discount)
    .add(reservation.tax);
  const additionalChargesTotal = sumAdditionalCharges(
    reservation.additionalCharges,
  );
  const billedAdditionalChargesTotal = reservation.additionalChargesTotal;
  const rawUnbilled = additionalChargesTotal.sub(
    billedAdditionalChargesTotal,
  );
  const unbilledAdditionalChargesTotal = rawUnbilled.lessThan(0)
    ? ZERO
    : rawUnbilled;
  const totalAmount = roomTotal.add(additionalChargesTotal);
  const rawRemaining = totalAmount.sub(reservation.paidAmount);
  const remainingAmount = rawRemaining.lessThan(0) ? ZERO : rawRemaining;
  const overpaidAmount = rawRemaining.lessThan(0)
    ? rawRemaining.abs()
    : ZERO;
  const isSettled = !rawRemaining.greaterThan(0);

  return {
    roomSubtotal: reservation.subtotal,
    discount: reservation.discount,
    tax: reservation.tax,
    roomTotal,
    additionalChargesTotal,
    billedAdditionalChargesTotal,
    unbilledAdditionalChargesTotal,
    totalAmount,
    paidAmount: reservation.paidAmount,
    remainingAmount,
    overpaidAmount,
    isSettled,
    canCheckOut: reservation.status === "CHECKED_IN" && isSettled,
    requiresAdminOverride:
      reservation.status === "CHECKED_IN" && rawRemaining.greaterThan(0),
  };
}

function evaluateCheckInEligibility(
  reservation: CheckInReservationShape,
  today = getHotelDateString(),
): CheckInEligibility {
  const blockers: EligibilityBlocker[] = [];
  const checkInDate = toDateOnlyString(reservation.checkInDate);
  const checkOutDate = toDateOnlyString(reservation.checkOutDate);

  switch (reservation.status) {
    case "PENDING":
      blockers.push({
        code: "NOT_CONFIRMED",
        message:
          "Reservasi belum dikonfirmasi. Konfirmasi reservasi atau catat pembayaran yang berhasil terlebih dahulu.",
        statusCode: 400,
      });
      break;
    case "CHECKED_IN":
      blockers.push({
        code: "ALREADY_CHECKED_IN",
        message:
          "Reservasi sudah berstatus CHECKED_IN (tamu sudah check-in sebelumnya).",
        statusCode: 409,
      });
      break;
    case "CHECKED_OUT":
      blockers.push({
        code: "ALREADY_CHECKED_OUT",
        message:
          "Reservasi sudah selesai (CHECKED_OUT) dan tidak dapat di-check-in kembali.",
        statusCode: 409,
      });
      break;
    case "CANCELLED":
      blockers.push({
        code: "CANCELLED",
        message:
          "Reservasi telah dibatalkan (CANCELLED) dan tidak dapat di-check-in.",
        statusCode: 400,
      });
      break;
    case "CONFIRMED":
      break;
    default:
      blockers.push({
        code: "INVALID_STATUS",
        message: `Status reservasi ${reservation.status} tidak dapat diproses untuk check-in.`,
        statusCode: 400,
      });
  }

  if (reservation.status === "CONFIRMED") {
    if (today >= checkOutDate) {
      blockers.push({
        code: "STAY_ENDED",
        message: `Tanggal reservasi sudah melewati batas check-out (${checkOutDate}).`,
        statusCode: 400,
      });
    }

    switch (reservation.room.status) {
      case "OCCUPIED":
        blockers.push({
          code: "ROOM_OCCUPIED",
          message: `Kamar ${reservation.room.roomNumber} saat ini sedang ditempati (OCCUPIED). Pastikan tamu sebelumnya telah check-out.`,
          statusCode: 409,
        });
        break;
      case "MAINTENANCE":
        blockers.push({
          code: "ROOM_MAINTENANCE",
          message: `Kamar ${reservation.room.roomNumber} sedang dalam pemeliharaan (MAINTENANCE) dan belum siap digunakan.`,
          statusCode: 400,
        });
        break;
      case "CLEANING":
        blockers.push({
          code: "ROOM_CLEANING",
          message: `Kamar ${reservation.room.roomNumber} sedang dibersihkan (CLEANING). Selesaikan housekeeping sebelum check-in.`,
          statusCode: 400,
        });
        break;
      case "AVAILABLE":
        break;
      default:
        blockers.push({
          code: "ROOM_NOT_READY",
          message: `Status kamar ${reservation.room.roomNumber} belum siap untuk check-in.`,
          statusCode: 400,
        });
    }
  }

  const isEarlyCheckIn = today < checkInDate;
  const isLateCheckIn = today > checkInDate && today < checkOutDate;

  return {
    canCheckIn: blockers.length === 0,
    blockers,
    isEarlyCheckIn,
    isLateCheckIn,
    requiresEarlyCheckInApproval: isEarlyCheckIn,
    hotelDate: today,
  };
}

function blockerToError(blocker: EligibilityBlocker) {
  if (blocker.statusCode === 409) {
    return ApiError.conflict(blocker.message, { code: blocker.code });
  }

  return ApiError.badRequest(blocker.message, { code: blocker.code });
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

function mapTransactionError(error: unknown, operation: string): unknown {
  if (error instanceof ApiError) {
    return error;
  }

  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return error;
  }

  if (error.code === "P2034") {
    return ApiError.conflict(
      `Proses ${operation} tidak dapat diselesaikan karena konflik transaksi. Silakan muat ulang data dan coba lagi.`,
    );
  }

  if (error.code === "P2004" || error.code === "P2039") {
    const details = [
      error.message,
      ...collectErrorText(error.meta),
      ...collectErrorText((error as { cause?: unknown }).cause),
    ]
      .join(" ")
      .toLowerCase();

    if (details.includes("reservations_no_active_room_overlap")) {
      return ApiError.conflict(
        "Kamar sudah dipakai oleh reservasi aktif lain pada rentang tanggal tersebut.",
      );
    }

    if (
      details.includes("reservations_total_amount_check") ||
      details.includes("reservations_remaining_amount_check")
    ) {
      return ApiError.badRequest(
        "Total tagihan atau sisa pembayaran tidak konsisten dengan aturan database. Muat ulang data reservasi.",
      );
    }

    if (details.includes("reservations_capacity_check")) {
      return ApiError.badRequest("Jumlah tamu melebihi kapasitas kamar.");
    }
  }

  return error;
}

/**
 * Daftar reservasi yang siap untuk check-in (Status: CONFIRMED).
 */
export async function listCheckInQueue(query: ListCheckInQuery) {
  const whereConditions: Prisma.ReservationWhereInput[] = [
    { status: "CONFIRMED" },
  ];

  if (query.q) {
    const rawSearch = query.q;
    const phoneSearch = rawSearch.replace(/[\s().-]/g, "");

    whereConditions.push({
      OR: [
        { reservationCode: { contains: rawSearch, mode: "insensitive" } },
        { guest: { fullName: { contains: rawSearch, mode: "insensitive" } } },
        { room: { roomNumber: { contains: rawSearch, mode: "insensitive" } } },
        ...(phoneSearch
          ? [{ guest: { phone: { contains: phoneSearch } } }]
          : []),
      ],
    });
  }

  if (query.date) {
    const filterDate = new Date(query.date);
    whereConditions.push({
      checkInDate: filterDate,
    });
  }

  const where: Prisma.ReservationWhereInput = { AND: whereConditions };

  const [reservations, total] = await Promise.all([
    prisma.reservation.findMany({
      where,
      include: reservationQueueInclude,
      orderBy: [{ checkInDate: "asc" }, { createdAt: "asc" }],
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
      hotelDate: getHotelDateString(),
    },
  };
}

/**
 * Detail reservasi sebelum check-in, termasuk kelayakan check-in dan tagihan.
 */
export async function getCheckInDetail(reservationId: string) {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: reservationDetailInclude,
  });

  if (!reservation) {
    throw ApiError.notFound("Reservasi tidak ditemukan.");
  }

  const eligibility = evaluateCheckInEligibility(reservation);
  const summary = buildBillingSummary(reservation);

  return {
    reservation,
    eligibility,
    summary,
  };
}

/**
 * Daftar tamu in-house yang sedang menginap & siap check-out (Status: CHECKED_IN).
 */
export async function listCheckOutQueue(query: ListCheckOutQuery) {
  const whereConditions: Prisma.ReservationWhereInput[] = [
    { status: "CHECKED_IN" },
  ];

  if (query.q) {
    const rawSearch = query.q;
    const phoneSearch = rawSearch.replace(/[\s().-]/g, "");

    whereConditions.push({
      OR: [
        { reservationCode: { contains: rawSearch, mode: "insensitive" } },
        { guest: { fullName: { contains: rawSearch, mode: "insensitive" } } },
        { room: { roomNumber: { contains: rawSearch, mode: "insensitive" } } },
        ...(phoneSearch
          ? [{ guest: { phone: { contains: phoneSearch } } }]
          : []),
      ],
    });
  }

  if (query.date) {
    const filterDate = new Date(query.date);
    whereConditions.push({
      checkOutDate: filterDate,
    });
  }

  const where: Prisma.ReservationWhereInput = { AND: whereConditions };

  const [reservations, total] = await Promise.all([
    prisma.reservation.findMany({
      where,
      include: reservationQueueInclude,
      orderBy: [{ checkOutDate: "asc" }, { createdAt: "asc" }],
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
      hotelDate: getHotelDateString(),
    },
  };
}

/**
 * Ringkasan data & tagihan reservasi sebelum proses checkout.
 */
export async function getCheckOutSummary(reservationId: string) {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: reservationDetailInclude,
  });

  if (!reservation) {
    throw ApiError.notFound("Reservasi tidak ditemukan.");
  }

  return {
    reservation,
    summary: buildBillingSummary(reservation),
  };
}

/**
 * Proses Check-in reservasi (CONFIRMED -> CHECKED_IN).
 * Mengubah status kamar menjadi OCCUPIED dan mencatat audit activity log.
 */
export async function processCheckIn(
  reservationId: string,
  input: CheckInInput,
  actor: Actor,
) {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const reservation = await tx.reservation.findUnique({
          where: { id: reservationId },
          include: reservationDetailInclude,
        });

        if (!reservation) {
          throw ApiError.notFound("Reservasi tidak ditemukan.");
        }

        const eligibility = evaluateCheckInEligibility(reservation);
        const firstBlocker = eligibility.blockers[0];

        if (firstBlocker) {
          throw blockerToError(firstBlocker);
        }

        if (eligibility.isEarlyCheckIn) {
          if (!input.overrideEarlyCheckIn) {
            throw ApiError.badRequest(
              `Tanggal check-in reservasi belum tiba (${toDateOnlyString(reservation.checkInDate)}). Aktifkan persetujuan early check-in jika tamu tiba lebih awal.`,
              { code: "EARLY_CHECK_IN_REQUIRES_APPROVAL" },
            );
          }

          if (actor.role !== "ADMIN") {
            throw ApiError.forbidden(
              "Hanya Admin yang berhak menyetujui early check-in.",
            );
          }
        }

        const now = new Date();
        const timestamp = formatTimestamp(now);
        const earlyTag = eligibility.isEarlyCheckIn
          ? " [Early Check-In Disetujui]"
          : "";
        const checkInNote = `\n[Check-In: ${timestamp} WIB oleh ${actor.name} (${actor.role})${earlyTag}${
          input.notes ? ` - Catatan: ${input.notes}` : ""
        }]`;
        const updatedNotes = reservation.notes
          ? `${reservation.notes}${checkInNote}`
          : checkInNote.trim();

        // Guard status CONFIRMED mencegah dua request check-in memproses
        // reservasi yang sama secara bersamaan.
        const reservationUpdate = await tx.reservation.updateMany({
          where: {
            id: reservation.id,
            status: "CONFIRMED",
          },
          data: {
            status: "CHECKED_IN",
            checkInAt: now,
            checkInBy: actor.id,
            notes: updatedNotes,
          },
        });

        if (reservationUpdate.count === 0) {
          throw ApiError.conflict(
            "Reservasi sudah diproses oleh petugas lain. Muat ulang data reservasi.",
            { code: "CHECK_IN_RACE" },
          );
        }

        const roomUpdate = await tx.room.updateMany({
          where: {
            id: reservation.roomId,
            status: "AVAILABLE",
          },
          data: {
            status: "OCCUPIED",
          },
        });

        if (roomUpdate.count === 0) {
          throw ApiError.conflict(
            `Status kamar ${reservation.room.roomNumber} berubah dan tidak lagi siap untuk check-in. Muat ulang data.`,
            { code: "ROOM_STATUS_CHANGED" },
          );
        }

        await recordActivity(tx, {
          userId: actor.id,
          action: "CHECK_IN",
          description: `Check-in reservasi ${reservation.reservationCode} kamar ${reservation.room.roomNumber} tamu ${reservation.guest.fullName} diproses oleh ${actor.name}.${earlyTag}`,
          entity: "reservation",
          entityId: reservation.id,
        });

        await recordActivity(tx, {
          userId: actor.id,
          action: "UPDATE_ROOM_STATUS",
          description: `Status kamar ${reservation.room.roomNumber} diubah menjadi OCCUPIED melalui check-in reservasi ${reservation.reservationCode}.`,
          entity: "room",
          entityId: reservation.roomId,
        });

        return tx.reservation.findUniqueOrThrow({
          where: { id: reservation.id },
          include: reservationDetailInclude,
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5_000,
        timeout: 15_000,
      },
    );
  } catch (error) {
    throw mapTransactionError(error, "check-in");
  }
}

/**
 * Menambahkan biaya tambahan yang belum ditagihkan pada reservasi in-house.
 * Total reservasi dan invoice (jika sudah terbit) langsung disinkronkan agar
 * pembayaran pelunasan dapat dicatat sebelum check-out.
 */
export async function addAdditionalCharges(
  reservationId: string,
  input: AddAdditionalChargesInput,
  actor: Actor,
) {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const reservation = await tx.reservation.findUnique({
          where: { id: reservationId },
          include: reservationDetailInclude,
        });

        if (!reservation) {
          throw ApiError.notFound("Reservasi tidak ditemukan.");
        }

        if (reservation.status !== "CHECKED_IN") {
          throw ApiError.badRequest(
            `Biaya tambahan hanya dapat ditambahkan pada reservasi berstatus CHECKED_IN. Status saat ini: ${reservation.status}.`,
            { code: "NOT_CHECKED_IN" },
          );
        }

        const createdCharges = [];
        for (const item of input.additionalCharges) {
          const unitPrice = new Prisma.Decimal(item.unitPrice.toFixed(2));
          const totalPrice = unitPrice.mul(item.quantity);
          createdCharges.push(
            await tx.additionalCharge.create({
              data: {
                reservationId: reservation.id,
                description: item.description,
                quantity: item.quantity,
                unitPrice,
                totalPrice,
              },
            }),
          );
        }

        const summary = buildBillingSummary({
          ...reservation,
          additionalCharges: [
            ...reservation.additionalCharges,
            ...createdCharges,
          ],
        });

        const updatedReservation = await tx.reservation.updateMany({
          where: {
            id: reservation.id,
            status: "CHECKED_IN",
          },
          data: {
            additionalChargesTotal: summary.additionalChargesTotal,
            totalAmount: summary.totalAmount,
            remainingAmount: summary.remainingAmount,
          },
        });

        if (updatedReservation.count === 0) {
          throw ApiError.conflict(
            "Reservasi sudah diproses oleh petugas lain. Muat ulang data reservasi.",
            { code: "CHARGE_RACE" },
          );
        }

        if (reservation.invoice) {
          await tx.invoice.update({
            where: { id: reservation.invoice.id },
            data: {
              additionalCharges: summary.additionalChargesTotal,
              totalAmount: summary.totalAmount,
            },
          });
        }

        await recordActivity(tx, {
          userId: actor.id,
          action: "ADD_ADDITIONAL_CHARGE",
          description: `Biaya tambahan sebesar Rp${summary.additionalChargesTotal.sub(
            reservation.additionalChargesTotal,
          ).toString()} ditambahkan ke reservasi ${reservation.reservationCode} oleh ${actor.name}. Total tagihan menjadi Rp${summary.totalAmount.toString()}.`,
          entity: "reservation",
          entityId: reservation.id,
        });

        const finalReservation = await tx.reservation.findUniqueOrThrow({
          where: { id: reservation.id },
          include: reservationDetailInclude,
        });

        return {
          reservation: finalReservation,
          summary: buildBillingSummary(finalReservation),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5_000,
        timeout: 15_000,
      },
    );
  } catch (error) {
    throw mapTransactionError(error, "penambahan biaya tambahan");
  }
}

/**
 * Proses Check-out reservasi (CHECKED_IN -> CHECKED_OUT).
 * Memvalidasi pelunasan tagihan, mengubah status kamar menjadi CLEANING/AVAILABLE,
 * menyinkronkan invoice, dan mencatat audit activity log.
 */
export async function processCheckOut(
  reservationId: string,
  input: CheckOutInput,
  actor: Actor,
) {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const reservation = await tx.reservation.findUnique({
          where: { id: reservationId },
          include: reservationDetailInclude,
        });

        if (!reservation) {
          throw ApiError.notFound("Reservasi tidak ditemukan.");
        }

        if (reservation.status === "CHECKED_OUT") {
          throw ApiError.conflict(
            "Reservasi sudah berstatus CHECKED_OUT (tamu sudah check-out sebelumnya).",
            { code: "ALREADY_CHECKED_OUT" },
          );
        }

        if (reservation.status !== "CHECKED_IN") {
          throw ApiError.badRequest(
            `Reservasi belum berstatus CHECKED_IN (status saat ini: ${reservation.status}). Tamu harus check-in terlebih dahulu sebelum dapat check-out.`,
            { code: "NOT_CHECKED_IN" },
          );
        }

        const createdCharges = [];
        for (const item of input.additionalCharges) {
          const unitPrice = new Prisma.Decimal(item.unitPrice.toFixed(2));
          const totalPrice = unitPrice.mul(item.quantity);
          createdCharges.push(
            await tx.additionalCharge.create({
              data: {
                reservationId: reservation.id,
                description: item.description,
                quantity: item.quantity,
                unitPrice,
                totalPrice,
              },
            }),
          );
        }

        const summary = buildBillingSummary({
          ...reservation,
          additionalCharges: [
            ...reservation.additionalCharges,
            ...createdCharges,
          ],
        });

        if (summary.remainingAmount.greaterThan(0)) {
          if (!input.overrideUnpaid) {
            throw ApiError.badRequest(
              `Proses check-out diblokir karena masih terdapat sisa tagihan sebesar Rp${summary.remainingAmount.toString()}. Lakukan pelunasan terlebih dahulu atau gunakan override Admin.`,
              {
                code: "UNPAID_BALANCE",
                billing: summary,
              },
            );
          }

          if (actor.role !== "ADMIN") {
            throw ApiError.forbidden(
              "Hanya Admin yang berhak melakukan override tagihan yang belum lunas.",
            );
          }
        }

        const now = new Date();
        const timestamp = formatTimestamp(now);
        const overrideTag = summary.remainingAmount.greaterThan(0)
          ? ` [Override Sisa Tagihan Rp${summary.remainingAmount.toString()}]`
          : "";
        const checkOutNote = `\n[Check-Out: ${timestamp} WIB oleh ${actor.name} (${actor.role})${overrideTag}${
          input.notes ? ` - Catatan: ${input.notes}` : ""
        }]`;
        const updatedNotes = reservation.notes
          ? `${reservation.notes}${checkOutNote}`
          : checkOutNote.trim();

        const targetRoomStatus = input.roomStatusAfter || "CLEANING";

        // Guard status CHECKED_IN mencegah check-out ganda/dua petugas.
        const reservationUpdate = await tx.reservation.updateMany({
          where: {
            id: reservation.id,
            status: "CHECKED_IN",
          },
          data: {
            status: "CHECKED_OUT",
            checkOutAt: now,
            checkOutBy: actor.id,
            additionalChargesTotal: summary.additionalChargesTotal,
            totalAmount: summary.totalAmount,
            remainingAmount: summary.remainingAmount,
            notes: updatedNotes,
          },
        });

        if (reservationUpdate.count === 0) {
          throw ApiError.conflict(
            "Reservasi sudah diproses oleh petugas lain. Muat ulang data reservasi.",
            { code: "CHECK_OUT_RACE" },
          );
        }

        await tx.room.update({
          where: { id: reservation.roomId },
          data: {
            status: targetRoomStatus,
          },
        });

        if (reservation.invoice) {
          await tx.invoice.update({
            where: { id: reservation.invoice.id },
            data: {
              additionalCharges: summary.additionalChargesTotal,
              totalAmount: summary.totalAmount,
            },
          });

          await recordActivity(tx, {
            userId: actor.id,
            action: "UPDATE_INVOICE",
            description: `Invoice ${reservation.invoice.invoiceNumber} disinkronkan dengan tagihan akhir check-out reservasi ${reservation.reservationCode} sebesar Rp${summary.totalAmount.toString()}.`,
            entity: "invoice",
            entityId: reservation.invoice.id,
          });
        }

        if (createdCharges.length > 0) {
          await recordActivity(tx, {
            userId: actor.id,
            action: "ADD_ADDITIONAL_CHARGE",
            description: `${createdCharges.length} biaya tambahan ditambahkan saat check-out reservasi ${reservation.reservationCode}. Total biaya tambahan menjadi Rp${summary.additionalChargesTotal.toString()}.`,
            entity: "reservation",
            entityId: reservation.id,
          });
        }

        await recordActivity(tx, {
          userId: actor.id,
          action: "CHECK_OUT",
          description: `Check-out reservasi ${reservation.reservationCode} kamar ${reservation.room.roomNumber} tamu ${reservation.guest.fullName} selesai diproses oleh ${actor.name}. Total tagihan Rp${summary.totalAmount.toString()}, dibayar Rp${summary.paidAmount.toString()}, sisa Rp${summary.remainingAmount.toString()}.${overrideTag}`,
          entity: "reservation",
          entityId: reservation.id,
        });

        await recordActivity(tx, {
          userId: actor.id,
          action: "UPDATE_ROOM_STATUS",
          description: `Status kamar ${reservation.room.roomNumber} diubah dari ${reservation.room.status} menjadi ${targetRoomStatus} setelah check-out reservasi ${reservation.reservationCode}.`,
          entity: "room",
          entityId: reservation.roomId,
        });

        const updatedReservation = await tx.reservation.findUniqueOrThrow({
          where: { id: reservation.id },
          include: reservationDetailInclude,
        });

        return {
          ...updatedReservation,
          billingSummary: {
            ...buildBillingSummary(updatedReservation),
            canCheckOut: false,
            overridden: summary.remainingAmount.greaterThan(0),
          },
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5_000,
        timeout: 15_000,
      },
    );
  } catch (error) {
    throw mapTransactionError(error, "check-out");
  }
}
