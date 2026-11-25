import type { ReservationStatus } from "./reservation";

export interface TrendPoint {
  date: string;
  total: number;
}

export interface DashboardStats {
  totalRooms: number;
  availableRooms: number;
  occupiedRooms: number;
  cleaningRooms: number;
  maintenanceRooms: number;
  totalReservations: number;
  todayReservations: number;
  inHouseGuests: number;
  recordedPayments: number;
}

export interface DashboardRoomStatus {
  total: number;
  AVAILABLE: number;
  OCCUPIED: number;
  CLEANING: number;
  MAINTENANCE: number;
}

export interface DashboardRecentReservation {
  id: string;
  reservationCode: string;
  checkInDate: string;
  checkOutDate: string;
  numberOfGuests: number;
  numberOfNights: number;
  totalAmount: string | number;
  status: ReservationStatus;
  createdAt: string;
  guest: {
    id: string;
    fullName: string;
  };
  room: {
    id: string;
    roomNumber: string;
    floor: number;
    roomType: {
      name: string;
    };
  };
}

export interface DashboardRevenue {
  total: string;
  today: string;
  range: string;
}

export interface DashboardRecentActivity {
  id: string;
  action: string;
  description: string | null;
  entity: string;
  entityId: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    role: string;
  };
}

export interface DashboardData {
  generatedAt: string;
  hotelDate: string;
  range: {
    days: number;
    startDate: string;
    endDate: string;
  };
  stats: DashboardStats;
  roomStatus: DashboardRoomStatus;
  reservationTrend: TrendPoint[];
  recentReservations: DashboardRecentReservation[];
  revenue?: DashboardRevenue;
  revenueTrend?: TrendPoint[];
  recentActivities?: DashboardRecentActivity[];
}

export interface ActivityLogItem {
  id: string;
  action: string;
  description: string | null;
  entity: string;
  entityId: string | null;
  createdAt: string;
  user: {
    id: string;
    name: string;
    role: string;
  };
}

export interface ActivityLogMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  actions: string[];
  entities: string[];
}

export interface ActivityLogListParams {
  q?: string;
  action?: string;
  entity?: string;
  page?: number;
  pageSize?: number;
}
