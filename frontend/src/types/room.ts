export type RoomStatus =
  | "AVAILABLE"
  | "OCCUPIED"
  | "CLEANING"
  | "MAINTENANCE";

export interface RoomType {
  id: string;
  name: string;
  description: string | null;
  capacity: number;
  size: number;
  facilities: string[];
  /** Prisma Decimal diserialisasi sebagai string. */
  price: string;
  image: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RoomTypeWithCount extends RoomType {
  _count: { rooms: number };
}

export interface RoomReservationSummary {
  id: string;
  reservationCode: string;
  checkInDate: string;
  checkOutDate: string;
  numberOfGuests: number;
  status: "PENDING" | "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";
  createdAt: string;
  guest: { fullName: string };
}

export interface Room {
  id: string;
  roomNumber: string;
  roomTypeId: string;
  floor: number;
  status: RoomStatus;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  roomType: RoomType;
  _count: { reservations: number };
  reservations?: RoomReservationSummary[];
}

export interface RoomStats {
  total: number;
  AVAILABLE: number;
  OCCUPIED: number;
  CLEANING: number;
  MAINTENANCE: number;
}

export interface RoomListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  stats: RoomStats;
  floors: number[];
}

export interface RoomListResult {
  rooms: Room[];
  meta: RoomListMeta;
}

export interface RoomListParams {
  q?: string;
  roomTypeId?: string;
  floor?: number | string;
  status?: RoomStatus | "";
  page?: number;
  pageSize?: number;
}

export interface RoomInput {
  roomNumber: string;
  roomTypeId: string;
  floor: number;
  description?: string | null;
  status?: RoomStatus;
}

export interface RoomTypeInput {
  name: string;
  description?: string | null;
  capacity: number;
  size: number;
  facilities: string[];
  price: number;
  image?: string | null;
}
