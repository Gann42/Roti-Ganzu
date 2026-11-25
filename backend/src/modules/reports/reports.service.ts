import type {
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  ReservationStatus,
  RoomStatus,
} from "../../generated/prisma/client.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import type { UserRole } from "../../types/auth.js";
import { generateCsv } from "../../utils/csv.js";
import {
  addHotelDays,
  getHotelDateString,
  hotelDateOnly,
  hotelDateStart,
} from "../../utils/hotel-date.js";
import type {
  BaseReportQuery,
  OccupancyReportQuery,
  PaymentReportQuery,
  ReservationReportQuery,
  RevenueReportQuery,
  RoomReportQuery,
} from "./reports.schema.js";

export interface ReportActor {
  id: string;
  role: UserRole;
}

function resolveDateRange(query: { startDate?: string; endDate?: string }) {
  const endDate = query.endDate || getHotelDateString();
  const startDate = query.startDate || addHotelDays(endDate, -29); // default 30 hari

  // Hitung jumlah hari
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  const diffDays =
    Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  return {
    startDate,
    endDate,
    totalDays: Math.max(1, diffDays),
  };
}

function formatDecimal(val: Prisma.Decimal | number | null | undefined): number {
  if (val === null || val === undefined) return 0;
  return Number(new Prisma.Decimal(val).toFixed(2));
}

// ==========================================
// 1. DASHBOARD SUMMARY REPORT
// ==========================================
export async function getDashboardReport(
  query: BaseReportQuery,
  actor: ReportActor,
) {
  const { startDate, endDate, totalDays } = resolveDateRange(query);
  const isAdmin = actor.role === "ADMIN";

  const dateStartUtc = hotelDateStart(startDate);
  const dateEndExclusiveUtc = hotelDateStart(addHotelDays(endDate, 1));
  const dateStartOnly = hotelDateOnly(startDate);
  const dateEndOnly = hotelDateOnly(endDate);

  // Filter kamar berdasarkan tipe jika disediakan
  const roomWhere: Prisma.RoomWhereInput = query.roomTypeId
    ? { roomTypeId: query.roomTypeId }
    : {};

  // 1. Ambil data kamar & tipe kamar
  const [rooms, roomTypes] = await Promise.all([
    prisma.room.findMany({
      where: roomWhere,
      include: { roomType: true },
    }),
    prisma.roomType.findMany({
      orderBy: { name: "asc" },
    }),
  ]);

  const totalRooms = rooms.length;
  const roomIds = rooms.map((r) => r.id);

  // 2. Ambil pembayaran sukses dalam rentang tanggal
  const payments = await prisma.payment.findMany({
    where: {
      paymentStatus: "SUCCESS",
      paymentDate: {
        gte: dateStartUtc,
        lt: dateEndExclusiveUtc,
      },
      ...(query.roomTypeId
        ? { reservation: { roomId: { in: roomIds } } }
        : {}),
    },
    include: {
      reservation: {
        include: {
          guest: true,
          room: { include: { roomType: true } },
        },
      },
    },
    orderBy: { paymentDate: "desc" },
  });

  const totalRevenue = payments.reduce(
    (sum, p) => sum.plus(p.amount),
    new Prisma.Decimal(0),
  );
  const totalPaymentsCount = payments.length;

  // 3. Ambil reservasi dalam rentang tanggal checkIn
  const reservations = await prisma.reservation.findMany({
    where: {
      checkInDate: {
        gte: dateStartOnly,
        lte: dateEndOnly,
      },
      ...(query.roomTypeId ? { roomId: { in: roomIds } } : {}),
    },
    include: {
      guest: true,
      room: { include: { roomType: true } },
    },
    orderBy: { checkInDate: "desc" },
  });

  const totalReservations = reservations.length;
  const totalGuests = reservations.reduce((sum, r) => sum + r.numberOfGuests, 0);

  // 4. Hitung Okupansi Kamar dalam rentang tanggal
  const activeReservationsForOccupancy = await prisma.reservation.findMany({
    where: {
      status: { in: ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] },
      checkInDate: { lt: hotelDateOnly(addHotelDays(endDate, 1)) },
      checkOutDate: { gt: dateStartOnly },
      ...(query.roomTypeId ? { roomId: { in: roomIds } } : {}),
    },
    select: {
      roomId: true,
      checkInDate: true,
      checkOutDate: true,
    },
  });

  let totalOccupiedRoomNights = 0;
  const dailyReservationsMap = new Map<string, number>();
  const dailyRevenueMap = new Map<string, number>();

  // Inisialisasi peta harian
  for (let i = 0; i < totalDays; i++) {
    const dStr = addHotelDays(startDate, i);
    dailyReservationsMap.set(dStr, 0);
    dailyRevenueMap.set(dStr, 0);
  }

  // Hitung okupansi per hari
  for (let i = 0; i < totalDays; i++) {
    const dayStr = addHotelDays(startDate, i);
    const dayDate = hotelDateOnly(dayStr);

    const occupiedRoomSet = new Set<string>();
    for (const res of activeReservationsForOccupancy) {
      if (res.checkInDate <= dayDate && res.checkOutDate > dayDate) {
        occupiedRoomSet.add(res.roomId);
      }
    }
    totalOccupiedRoomNights += occupiedRoomSet.size;
  }

  // Isi tren reservasi harian
  for (const r of reservations) {
    const dStr = r.checkInDate.toISOString().slice(0, 10);
    if (dailyReservationsMap.has(dStr)) {
      dailyReservationsMap.set(dStr, (dailyReservationsMap.get(dStr) ?? 0) + 1);
    }
  }

  // Isi tren pendapatan harian
  for (const p of payments) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(p.paymentDate);
    const val = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((x) => x.type === type)?.value ?? "";
    const pDateStr = `${val("year")}-${val("month")}-${val("day")}`;

    if (dailyRevenueMap.has(pDateStr)) {
      dailyRevenueMap.set(
        pDateStr,
        (dailyRevenueMap.get(pDateStr) ?? 0) + Number(p.amount),
      );
    }
  }

  const capacityRoomNights = totalRooms * totalDays;
  const averageOccupancyRate =
    capacityRoomNights > 0
      ? Number(((totalOccupiedRoomNights / capacityRoomNights) * 100).toFixed(2))
      : 0;

  // 5. Statistik per Tipe Kamar
  const relevantRoomTypes = query.roomTypeId
    ? roomTypes.filter((rt) => rt.id === query.roomTypeId)
    : roomTypes;

  const roomTypeStats = relevantRoomTypes.map((rt) => {
    const typeRooms = rooms.filter((r) => r.roomTypeId === rt.id);
    const typeRoomIds = new Set(typeRooms.map((r) => r.id));
    const typeReservations = reservations.filter((r) =>
      typeRoomIds.has(r.roomId),
    );

    // Okupansi tipe kamar
    let typeOccupiedNights = 0;
    for (let i = 0; i < totalDays; i++) {
      const dayStr = addHotelDays(startDate, i);
      const dayDate = hotelDateOnly(dayStr);
      const daySet = new Set<string>();
      for (const res of activeReservationsForOccupancy) {
        if (
          typeRoomIds.has(res.roomId) &&
          res.checkInDate <= dayDate &&
          res.checkOutDate > dayDate
        ) {
          daySet.add(res.roomId);
        }
      }
      typeOccupiedNights += daySet.size;
    }
    const typeCapacity = typeRooms.length * totalDays;
    const typeOccupancyRate =
      typeCapacity > 0
        ? Number(((typeOccupiedNights / typeCapacity) * 100).toFixed(2))
        : 0;

    const typePayments = payments.filter((p) =>
      typeRoomIds.has(p.reservation.roomId),
    );
    const typeRevenue = typePayments.reduce(
      (sum, p) => sum.plus(p.amount),
      new Prisma.Decimal(0),
    );

    return {
      roomTypeId: rt.id,
      roomTypeName: rt.name,
      totalRooms: typeRooms.length,
      totalReservations: typeReservations.length,
      occupancyRate: typeOccupancyRate,
      ...(isAdmin ? { revenue: formatDecimal(typeRevenue) } : {}),
    };
  });

  const dailyReservations = Array.from(dailyReservationsMap.entries()).map(
    ([date, count]) => ({ date, count }),
  );

  const dailyRevenue = Array.from(dailyRevenueMap.entries()).map(
    ([date, total]) => ({
      date,
      total: Number(total.toFixed(2)),
    }),
  );

  return {
    period: { startDate, endDate, totalDays },
    totalReservations,
    totalGuests,
    totalRooms,
    occupancyRate: averageOccupancyRate,
    totalOccupiedRoomNights,
    capacityRoomNights,
    dailyReservations,
    roomTypeStats,
    ...(isAdmin
      ? {
          totalRevenue: formatDecimal(totalRevenue),
          totalPayments: totalPaymentsCount,
          dailyRevenue,
          recentTransactions: payments.slice(0, 8).map((p) => ({
            id: p.id,
            paymentCode: p.paymentCode,
            reservationCode: p.reservation.reservationCode,
            guestName: p.reservation.guest.fullName,
            roomNumber: p.reservation.room.roomNumber,
            roomTypeName: p.reservation.room.roomType.name,
            amount: formatDecimal(p.amount),
            paymentMethod: p.paymentMethod,
            paymentType: p.paymentType,
            paymentDate: p.paymentDate,
          })),
        }
      : {}),
  };
}

// ==========================================
// 2. REVENUE REPORT (ADMIN ONLY)
// ==========================================
export async function getRevenueReport(query: RevenueReportQuery) {
  const { startDate, endDate, totalDays } = resolveDateRange(query);
  const dateStartUtc = hotelDateStart(startDate);
  const dateEndExclusiveUtc = hotelDateStart(addHotelDays(endDate, 1));

  let roomIds: string[] | undefined;
  if (query.roomTypeId) {
    const rooms = await prisma.room.findMany({
      where: { roomTypeId: query.roomTypeId },
      select: { id: true },
    });
    roomIds = rooms.map((r) => r.id);
  }

  const payments = await prisma.payment.findMany({
    where: {
      paymentStatus: "SUCCESS",
      paymentDate: {
        gte: dateStartUtc,
        lt: dateEndExclusiveUtc,
      },
      ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
      ...(roomIds ? { reservation: { roomId: { in: roomIds } } } : {}),
    },
    include: {
      reservation: {
        include: {
          guest: true,
          room: { include: { roomType: true } },
        },
      },
    },
    orderBy: { paymentDate: "desc" },
  });

  const totalRevenue = payments.reduce(
    (sum, p) => sum.plus(p.amount),
    new Prisma.Decimal(0),
  );
  const totalTransactions = payments.length;
  const averageDailyRevenue =
    totalDays > 0 ? Number((Number(totalRevenue) / totalDays).toFixed(2)) : 0;

  // Breakdown metode pembayaran
  const byPaymentMethod: Record<PaymentMethod, number> = {
    CASH: 0,
    TRANSFER: 0,
    QRIS: 0,
  };

  const dailyMap = new Map<string, { total: number; count: number }>();
  for (let i = 0; i < totalDays; i++) {
    dailyMap.set(addHotelDays(startDate, i), { total: 0, count: 0 });
  }

  for (const p of payments) {
    byPaymentMethod[p.paymentMethod] =
      (byPaymentMethod[p.paymentMethod] ?? 0) + Number(p.amount);

    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(p.paymentDate);
    const val = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((x) => x.type === type)?.value ?? "";
    const pDateStr = `${val("year")}-${val("month")}-${val("day")}`;

    if (dailyMap.has(pDateStr)) {
      const entry = dailyMap.get(pDateStr)!;
      entry.total += Number(p.amount);
      entry.count += 1;
    }
  }

  const dailyTrend = Array.from(dailyMap.entries()).map(([date, val]) => ({
    date,
    total: Number(val.total.toFixed(2)),
    count: val.count,
  }));

  return {
    period: { startDate, endDate, totalDays },
    summary: {
      totalRevenue: formatDecimal(totalRevenue),
      totalTransactions,
      averageDailyRevenue,
    },
    byPaymentMethod: {
      CASH: Number(byPaymentMethod.CASH.toFixed(2)),
      TRANSFER: Number(byPaymentMethod.TRANSFER.toFixed(2)),
      QRIS: Number(byPaymentMethod.QRIS.toFixed(2)),
    },
    dailyTrend,
    transactions: payments.map((p) => ({
      id: p.id,
      paymentCode: p.paymentCode,
      reservationCode: p.reservation.reservationCode,
      guestName: p.reservation.guest.fullName,
      roomNumber: p.reservation.room.roomNumber,
      roomTypeName: p.reservation.room.roomType.name,
      paymentMethod: p.paymentMethod,
      paymentType: p.paymentType,
      amount: formatDecimal(p.amount),
      paymentDate: p.paymentDate,
      notes: p.notes,
    })),
  };
}

// ==========================================
// 3. RESERVATIONS REPORT (ADMIN & RECEPTIONIST)
// ==========================================
export async function getReservationsReport(query: ReservationReportQuery) {
  const { startDate, endDate, totalDays } = resolveDateRange(query);
  const dateStartOnly = hotelDateOnly(startDate);
  const dateEndOnly = hotelDateOnly(endDate);

  let roomIds: string[] | undefined;
  if (query.roomTypeId) {
    const rooms = await prisma.room.findMany({
      where: { roomTypeId: query.roomTypeId },
      select: { id: true },
    });
    roomIds = rooms.map((r) => r.id);
  }

  const reservations = await prisma.reservation.findMany({
    where: {
      checkInDate: {
        gte: dateStartOnly,
        lte: dateEndOnly,
      },
      ...(query.status ? { status: query.status } : {}),
      ...(roomIds ? { roomId: { in: roomIds } } : {}),
    },
    include: {
      guest: true,
      room: { include: { roomType: true } },
    },
    orderBy: { checkInDate: "desc" },
  });

  const totalReservations = reservations.length;
  const totalNights = reservations.reduce((sum, r) => sum + r.numberOfNights, 0);
  const totalGuests = reservations.reduce((sum, r) => sum + r.numberOfGuests, 0);
  const totalAmount = reservations.reduce(
    (sum, r) => sum.plus(r.totalAmount),
    new Prisma.Decimal(0),
  );
  const averageLengthOfStay =
    totalReservations > 0
      ? Number((totalNights / totalReservations).toFixed(1))
      : 0;

  const byStatus: Record<ReservationStatus, number> = {
    PENDING: 0,
    CONFIRMED: 0,
    CHECKED_IN: 0,
    CHECKED_OUT: 0,
    CANCELLED: 0,
  };

  for (const r of reservations) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
  }

  return {
    period: { startDate, endDate, totalDays },
    summary: {
      totalReservations,
      totalNights,
      averageLengthOfStay,
      totalGuests,
      totalAmount: formatDecimal(totalAmount),
    },
    byStatus,
    reservations: reservations.map((r) => ({
      id: r.id,
      reservationCode: r.reservationCode,
      guestName: r.guest.fullName,
      guestPhone: r.guest.phone,
      roomNumber: r.room.roomNumber,
      roomTypeName: r.room.roomType.name,
      checkInDate: r.checkInDate,
      checkOutDate: r.checkOutDate,
      numberOfNights: r.numberOfNights,
      numberOfGuests: r.numberOfGuests,
      totalAmount: formatDecimal(r.totalAmount),
      paidAmount: formatDecimal(r.paidAmount),
      remainingAmount: formatDecimal(r.remainingAmount),
      status: r.status,
      createdAt: r.createdAt,
    })),
  };
}

// ==========================================
// 4. OCCUPANCY REPORT (ADMIN & RECEPTIONIST)
// ==========================================
export async function getOccupancyReport(query: OccupancyReportQuery) {
  const { startDate, endDate, totalDays } = resolveDateRange(query);
  const dateStartOnly = hotelDateOnly(startDate);
  const dateEndExclusiveOnly = hotelDateOnly(addHotelDays(endDate, 1));

  const roomWhere: Prisma.RoomWhereInput = query.roomTypeId
    ? { roomTypeId: query.roomTypeId }
    : {};

  const [rooms, roomTypes] = await Promise.all([
    prisma.room.findMany({
      where: roomWhere,
      include: { roomType: true },
      orderBy: { roomNumber: "asc" },
    }),
    prisma.roomType.findMany({
      orderBy: { name: "asc" },
    }),
  ]);

  const totalRooms = rooms.length;
  const roomIds = rooms.map((r) => r.id);

  const activeReservations = await prisma.reservation.findMany({
    where: {
      status: { in: ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT"] },
      checkInDate: { lt: dateEndExclusiveOnly },
      checkOutDate: { gt: dateStartOnly },
      roomId: { in: roomIds },
    },
    select: {
      roomId: true,
      checkInDate: true,
      checkOutDate: true,
      room: { select: { roomTypeId: true } },
    },
  });

  const dailyOccupancy: Array<{
    date: string;
    totalRooms: number;
    occupiedRooms: number;
    occupancyRate: number;
  }> = [];

  let totalOccupiedRoomNights = 0;

  for (let i = 0; i < totalDays; i++) {
    const dayStr = addHotelDays(startDate, i);
    const dayDate = hotelDateOnly(dayStr);
    const occupiedRoomSet = new Set<string>();

    for (const res of activeReservations) {
      if (res.checkInDate <= dayDate && res.checkOutDate > dayDate) {
        occupiedRoomSet.add(res.roomId);
      }
    }

    const occupiedCount = occupiedRoomSet.size;
    totalOccupiedRoomNights += occupiedCount;
    const rate =
      totalRooms > 0
        ? Number(((occupiedCount / totalRooms) * 100).toFixed(2))
        : 0;

    dailyOccupancy.push({
      date: dayStr,
      totalRooms,
      occupiedRooms: occupiedCount,
      occupancyRate: rate,
    });
  }

  const totalCapacityRoomNights = totalRooms * totalDays;
  const averageOccupancyRate =
    totalCapacityRoomNights > 0
      ? Number(
          ((totalOccupiedRoomNights / totalCapacityRoomNights) * 100).toFixed(2),
        )
      : 0;

  // Breakdown per tipe kamar
  const relevantTypes = query.roomTypeId
    ? roomTypes.filter((rt) => rt.id === query.roomTypeId)
    : roomTypes;

  const byRoomType = relevantTypes.map((rt) => {
    const typeRooms = rooms.filter((r) => r.roomTypeId === rt.id);
    const typeRoomIds = new Set(typeRooms.map((r) => r.id));
    const typeCapacity = typeRooms.length * totalDays;

    let typeOccupiedNights = 0;
    for (let i = 0; i < totalDays; i++) {
      const dayStr = addHotelDays(startDate, i);
      const dayDate = hotelDateOnly(dayStr);
      const dayOccupied = new Set<string>();

      for (const res of activeReservations) {
        if (
          typeRoomIds.has(res.roomId) &&
          res.checkInDate <= dayDate &&
          res.checkOutDate > dayDate
        ) {
          dayOccupied.add(res.roomId);
        }
      }
      typeOccupiedNights += dayOccupied.size;
    }

    const typeRate =
      typeCapacity > 0
        ? Number(((typeOccupiedNights / typeCapacity) * 100).toFixed(2))
        : 0;

    return {
      roomTypeId: rt.id,
      roomTypeName: rt.name,
      totalRooms: typeRooms.length,
      capacityRoomNights: typeCapacity,
      occupiedRoomNights: typeOccupiedNights,
      occupancyRate: typeRate,
    };
  });

  return {
    period: { startDate, endDate, totalDays },
    totalRooms,
    totalAvailableRoomNights: totalCapacityRoomNights,
    totalOccupiedRoomNights,
    averageOccupancyRate,
    byRoomType,
    dailyOccupancy,
  };
}

// ==========================================
// 5. PAYMENTS REPORT (ADMIN ONLY)
// ==========================================
export async function getPaymentsReport(query: PaymentReportQuery) {
  const { startDate, endDate, totalDays } = resolveDateRange(query);
  const dateStartUtc = hotelDateStart(startDate);
  const dateEndExclusiveUtc = hotelDateStart(addHotelDays(endDate, 1));

  let roomIds: string[] | undefined;
  if (query.roomTypeId) {
    const rooms = await prisma.room.findMany({
      where: { roomTypeId: query.roomTypeId },
      select: { id: true },
    });
    roomIds = rooms.map((r) => r.id);
  }

  const payments = await prisma.payment.findMany({
    where: {
      paymentDate: {
        gte: dateStartUtc,
        lt: dateEndExclusiveUtc,
      },
      ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
      ...(query.paymentStatus ? { paymentStatus: query.paymentStatus } : {}),
      ...(query.paymentType ? { paymentType: query.paymentType } : {}),
      ...(roomIds ? { reservation: { roomId: { in: roomIds } } } : {}),
    },
    include: {
      reservation: {
        include: {
          guest: true,
          room: { include: { roomType: true } },
        },
      },
    },
    orderBy: { paymentDate: "desc" },
  });

  const successPayments = payments.filter((p) => p.paymentStatus === "SUCCESS");
  const totalSuccessAmount = successPayments.reduce(
    (sum, p) => sum.plus(p.amount),
    new Prisma.Decimal(0),
  );

  const byPaymentMethod: Record<PaymentMethod, number> = {
    CASH: 0,
    TRANSFER: 0,
    QRIS: 0,
  };
  const byPaymentType: Record<PaymentType, number> = {
    DEPOSIT: 0,
    SETTLEMENT: 0,
  };
  const byPaymentStatus: Record<PaymentStatus, number> = {
    SUCCESS: 0,
    PENDING: 0,
    FAILED: 0,
  };

  for (const p of payments) {
    byPaymentStatus[p.paymentStatus] =
      (byPaymentStatus[p.paymentStatus] ?? 0) + 1;

    if (p.paymentStatus === "SUCCESS") {
      byPaymentMethod[p.paymentMethod] =
        (byPaymentMethod[p.paymentMethod] ?? 0) + Number(p.amount);
      byPaymentType[p.paymentType] =
        (byPaymentType[p.paymentType] ?? 0) + Number(p.amount);
    }
  }

  return {
    period: { startDate, endDate, totalDays },
    summary: {
      totalSuccessAmount: formatDecimal(totalSuccessAmount),
      totalSuccessCount: successPayments.length,
      totalPendingCount: byPaymentStatus.PENDING,
      totalFailedCount: byPaymentStatus.FAILED,
      totalTransactions: payments.length,
    },
    byPaymentMethod: {
      CASH: Number(byPaymentMethod.CASH.toFixed(2)),
      TRANSFER: Number(byPaymentMethod.TRANSFER.toFixed(2)),
      QRIS: Number(byPaymentMethod.QRIS.toFixed(2)),
    },
    byPaymentType: {
      DEPOSIT: Number(byPaymentType.DEPOSIT.toFixed(2)),
      SETTLEMENT: Number(byPaymentType.SETTLEMENT.toFixed(2)),
    },
    payments: payments.map((p) => ({
      id: p.id,
      paymentCode: p.paymentCode,
      reservationCode: p.reservation.reservationCode,
      guestName: p.reservation.guest.fullName,
      roomNumber: p.reservation.room.roomNumber,
      roomTypeName: p.reservation.room.roomType.name,
      paymentMethod: p.paymentMethod,
      paymentType: p.paymentType,
      paymentStatus: p.paymentStatus,
      amount: formatDecimal(p.amount),
      paymentDate: p.paymentDate,
      notes: p.notes,
    })),
  };
}

// ==========================================
// 6. ROOMS REPORT (ADMIN & RECEPTIONIST)
// ==========================================
export async function getRoomsReport(
  query: RoomReportQuery,
  actor: ReportActor,
) {
  const isAdmin = actor.role === "ADMIN";

  const rooms = await prisma.room.findMany({
    where: {
      ...(query.roomTypeId ? { roomTypeId: query.roomTypeId } : {}),
      ...(query.status ? { status: query.status } : {}),
    },
    include: {
      roomType: true,
      reservations: {
        include: {
          payments: {
            where: { paymentStatus: "SUCCESS" },
          },
        },
      },
    },
    orderBy: { roomNumber: "asc" },
  });

  const byStatus: Record<RoomStatus, number> = {
    AVAILABLE: 0,
    OCCUPIED: 0,
    CLEANING: 0,
    MAINTENANCE: 0,
  };

  for (const r of rooms) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
  }

  return {
    totalRooms: rooms.length,
    byStatus,
    rooms: rooms.map((r) => {
      const reservationCount = r.reservations.length;
      let roomRevenue = new Prisma.Decimal(0);
      for (const res of r.reservations) {
        for (const pay of res.payments) {
          roomRevenue = roomRevenue.plus(pay.amount);
        }
      }

      return {
        id: r.id,
        roomNumber: r.roomNumber,
        floor: r.floor,
        roomTypeId: r.roomTypeId,
        roomTypeName: r.roomType.name,
        price: formatDecimal(r.roomType.price),
        status: r.status,
        reservationCount,
        ...(isAdmin ? { totalRevenue: formatDecimal(roomRevenue) } : {}),
      };
    }),
  };
}

// ==========================================
// 7. EXPORT CSV SERVICES
// ==========================================

export async function exportRevenueCsv(query: RevenueReportQuery): Promise<string> {
  const report = await getRevenueReport(query);

  const headers = [
    "Kode Pembayaran",
    "Kode Reservasi",
    "Nama Tamu",
    "Nomor Kamar",
    "Tipe Kamar",
    "Metode Pembayaran",
    "Tipe Pembayaran",
    "Nominal (IDR)",
    "Tanggal Pembayaran",
    "Catatan",
  ];

  const rows = report.transactions.map((tx) => [
    tx.paymentCode,
    tx.reservationCode,
    tx.guestName,
    tx.roomNumber,
    tx.roomTypeName,
    tx.paymentMethod,
    tx.paymentType,
    tx.amount,
    tx.paymentDate.toISOString().slice(0, 19).replace("T", " "),
    tx.notes ?? "-",
  ]);

  return generateCsv(headers, rows);
}

export async function exportReservationsCsv(
  query: ReservationReportQuery,
): Promise<string> {
  const report = await getReservationsReport(query);

  const headers = [
    "Kode Reservasi",
    "Nama Tamu",
    "No. Telepon",
    "Nomor Kamar",
    "Tipe Kamar",
    "Check-In",
    "Check-Out",
    "Malam",
    "Jumlah Tamu",
    "Total Tagihan (IDR)",
    "Terbayar (IDR)",
    "Sisa Tagihan (IDR)",
    "Status",
  ];

  const rows = report.reservations.map((r) => [
    r.reservationCode,
    r.guestName,
    r.guestPhone,
    r.roomNumber,
    r.roomTypeName,
    r.checkInDate.toISOString().slice(0, 10),
    r.checkOutDate.toISOString().slice(0, 10),
    r.numberOfNights,
    r.numberOfGuests,
    r.totalAmount,
    r.paidAmount,
    r.remainingAmount,
    r.status,
  ]);

  return generateCsv(headers, rows);
}

export async function exportOccupancyCsv(
  query: OccupancyReportQuery,
): Promise<string> {
  const report = await getOccupancyReport(query);

  const headers = [
    "Tanggal",
    "Total Kamar",
    "Kamar Terisi",
    "Tingkat Okupansi (%)",
  ];

  const rows = report.dailyOccupancy.map((d) => [
    d.date,
    d.totalRooms,
    d.occupiedRooms,
    d.occupancyRate,
  ]);

  return generateCsv(headers, rows);
}

export async function exportPaymentsCsv(
  query: PaymentReportQuery,
): Promise<string> {
  const report = await getPaymentsReport(query);

  const headers = [
    "Kode Pembayaran",
    "Kode Reservasi",
    "Nama Tamu",
    "Nomor Kamar",
    "Tipe Kamar",
    "Metode Pembayaran",
    "Tipe Pembayaran",
    "Status Pembayaran",
    "Nominal (IDR)",
    "Tanggal Pembayaran",
    "Catatan",
  ];

  const rows = report.payments.map((p) => [
    p.paymentCode,
    p.reservationCode,
    p.guestName,
    p.roomNumber,
    p.roomTypeName,
    p.paymentMethod,
    p.paymentType,
    p.paymentStatus,
    p.amount,
    p.paymentDate.toISOString().slice(0, 19).replace("T", " "),
    p.notes ?? "-",
  ]);

  return generateCsv(headers, rows);
}

export async function exportRoomsCsv(
  query: RoomReportQuery,
  actor: ReportActor,
): Promise<string> {
  const report = await getRoomsReport(query, actor);
  const isAdmin = actor.role === "ADMIN";

  const headers = [
    "Nomor Kamar",
    "Lantai",
    "Tipe Kamar",
    "Harga (IDR)",
    "Status",
    "Total Reservasi",
    ...(isAdmin ? ["Total Pendapatan (IDR)"] : []),
  ];

  const rows = report.rooms.map((r) => [
    r.roomNumber,
    r.floor,
    r.roomTypeName,
    r.price,
    r.status,
    r.reservationCount,
    ...(isAdmin ? [r.totalRevenue ?? 0] : []),
  ]);

  return generateCsv(headers, rows);
}
