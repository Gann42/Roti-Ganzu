import type { RoomStatus } from "../../generated/prisma/client.js";
import { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import type { UserRole } from "../../types/auth.js";
import {
  addHotelDays,
  getHotelDateString,
  hotelDateOnly,
  hotelDateStart,
} from "../../utils/hotel-date.js";
import type { DashboardQuery } from "./dashboard.schema.js";

const recentReservationSelect = {
  id: true,
  reservationCode: true,
  checkInDate: true,
  checkOutDate: true,
  numberOfGuests: true,
  numberOfNights: true,
  totalAmount: true,
  status: true,
  createdAt: true,
  guest: {
    select: {
      id: true,
      fullName: true,
    },
  },
  room: {
    select: {
      id: true,
      roomNumber: true,
      floor: true,
      roomType: {
        select: {
          name: true,
        },
      },
    },
  },
} satisfies Prisma.ReservationSelect;

const recentActivitySelect = {
  id: true,
  action: true,
  description: true,
  entity: true,
  entityId: true,
  createdAt: true,
  user: {
    select: {
      id: true,
      name: true,
      role: true,
    },
  },
} satisfies Prisma.ActivityLogSelect;

const emptyRoomStatus: Record<RoomStatus, number> = {
  AVAILABLE: 0,
  OCCUPIED: 0,
  CLEANING: 0,
  MAINTENANCE: 0,
};

function decimalString(value: Prisma.Decimal | null | undefined) {
  return (value ?? new Prisma.Decimal(0)).toFixed(2);
}

function buildTrend(
  days: number,
  startDate: string,
  values: Map<string, number>,
) {
  return Array.from({ length: days }, (_, index) => {
    const date = addHotelDays(startDate, index);

    return {
      date,
      total: values.get(date) ?? 0,
    };
  });
}

export interface DashboardActor {
  id: string;
  role: UserRole;
}

/**
 * Ringkasan dashboard dari data PostgreSQL.
 *
 * Resepsionis mendapat statistik operasional, tren reservasi, reservasi
 * terbaru, dan status kamar. Nominal pendapatan serta audit aktivitas hanya
 * disertakan untuk ADMIN sesuai matriks hak akses PRD.
 */
export async function getDashboard(
  query: DashboardQuery,
  actor: DashboardActor,
) {
  const hotelDate = getHotelDateString();
  const startDate = addHotelDays(hotelDate, -(query.days - 1));
  const endDateExclusive = addHotelDays(hotelDate, 1);

  const startDateOnly = hotelDateOnly(startDate);
  const todayDateOnly = hotelDateOnly(hotelDate);
  const endDateOnlyExclusive = hotelDateOnly(endDateExclusive);
  const rangeStart = hotelDateStart(startDate);
  const todayStart = hotelDateStart(hotelDate);
  const tomorrowStart = hotelDateStart(endDateExclusive);

  const [
    roomRows,
    totalReservations,
    todayReservations,
    inHouseAggregate,
    recordedPayments,
    recentReservations,
    reservationTrendRows,
  ] = await Promise.all([
    prisma.room.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.reservation.count(),
    prisma.reservation.count({
      where: {
        checkInDate: { gte: todayDateOnly, lt: endDateOnlyExclusive },
        status: { not: "CANCELLED" },
      },
    }),
    prisma.reservation.aggregate({
      where: { status: "CHECKED_IN" },
      _sum: { numberOfGuests: true },
    }),
    prisma.payment.count(),
    prisma.reservation.findMany({
      select: recentReservationSelect,
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.reservation.groupBy({
      by: ["checkInDate"],
      where: {
        checkInDate: { gte: startDateOnly, lt: endDateOnlyExclusive },
        status: { not: "CANCELLED" },
      },
      _count: { _all: true },
    }),
  ]);

  const roomStatus: Record<RoomStatus, number> = { ...emptyRoomStatus };

  for (const row of roomRows) {
    roomStatus[row.status] = row._count._all;
  }

  const totalRooms = Object.values(roomStatus).reduce(
    (sum, count) => sum + count,
    0,
  );

  const reservationCountByDate = new Map<string, number>();

  for (const row of reservationTrendRows) {
    reservationCountByDate.set(
      row.checkInDate.toISOString().slice(0, 10),
      row._count._all,
    );
  }

  const reservationTrend = buildTrend(
    query.days,
    startDate,
    reservationCountByDate,
  );

  const base = {
    generatedAt: new Date(),
    hotelDate,
    range: {
      days: query.days,
      startDate,
      endDate: hotelDate,
    },
    stats: {
      totalRooms,
      availableRooms: roomStatus.AVAILABLE,
      occupiedRooms: roomStatus.OCCUPIED,
      cleaningRooms: roomStatus.CLEANING,
      maintenanceRooms: roomStatus.MAINTENANCE,
      totalReservations,
      todayReservations,
      inHouseGuests: inHouseAggregate._sum.numberOfGuests ?? 0,
      recordedPayments,
    },
    roomStatus: {
      total: totalRooms,
      ...roomStatus,
    },
    reservationTrend,
    recentReservations,
  };

  if (actor.role !== "ADMIN") {
    return base;
  }

  const [
    totalRevenueAggregate,
    todayRevenueAggregate,
    rangeRevenueAggregate,
    rangePayments,
    recentActivities,
  ] = await Promise.all([
    prisma.payment.aggregate({
      where: { paymentStatus: "SUCCESS" },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: {
        paymentStatus: "SUCCESS",
        paymentDate: { gte: todayStart, lt: tomorrowStart },
      },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: {
        paymentStatus: "SUCCESS",
        paymentDate: { gte: rangeStart, lt: tomorrowStart },
      },
      _sum: { amount: true },
    }),
    prisma.payment.findMany({
      where: {
        paymentStatus: "SUCCESS",
        paymentDate: { gte: rangeStart, lt: tomorrowStart },
      },
      select: {
        paymentDate: true,
        amount: true,
      },
    }),
    prisma.activityLog.findMany({
      select: recentActivitySelect,
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
  ]);

  const revenueByDate = new Map<string, number>();

  for (const payment of rangePayments) {
    const key = getHotelDateString(payment.paymentDate);
    const current = revenueByDate.get(key) ?? 0;

    revenueByDate.set(key, current + Number(payment.amount));
  }

  const revenueTrend = buildTrend(query.days, startDate, revenueByDate);

  return {
    ...base,
    revenue: {
      total: decimalString(totalRevenueAggregate._sum.amount),
      today: decimalString(todayRevenueAggregate._sum.amount),
      range: decimalString(rangeRevenueAggregate._sum.amount),
    },
    revenueTrend,
    recentActivities,
  };
}
