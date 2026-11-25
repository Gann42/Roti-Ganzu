export interface ReportPeriod {
  startDate: string;
  endDate: string;
  totalDays: number;
}

export interface RoomTypeReportStat {
  roomTypeId: string;
  roomTypeName: string;
  totalRooms: number;
  totalReservations: number;
  occupancyRate: number;
  revenue?: number;
}

export interface ReportTrendPoint {
  date: string;
  total?: number;
  count?: number;
}

export interface RecentTransactionReportItem {
  id: string;
  paymentCode: string;
  reservationCode: string;
  guestName: string;
  roomNumber: string;
  roomTypeName: string;
  amount: number;
  paymentMethod: "CASH" | "TRANSFER" | "QRIS";
  paymentType: "DEPOSIT" | "SETTLEMENT";
  paymentDate: string;
}

export interface DashboardReportData {
  period: ReportPeriod;
  totalReservations: number;
  totalGuests: number;
  totalRooms: number;
  occupancyRate: number;
  totalOccupiedRoomNights: number;
  capacityRoomNights: number;
  dailyReservations: Array<{ date: string; count: number }>;
  roomTypeStats: RoomTypeReportStat[];
  totalRevenue?: number;
  totalPayments?: number;
  dailyRevenue?: Array<{ date: string; total: number }>;
  recentTransactions?: RecentTransactionReportItem[];
}

export interface ReportFilterParams {
  startDate?: string;
  endDate?: string;
  roomTypeId?: string;
}
