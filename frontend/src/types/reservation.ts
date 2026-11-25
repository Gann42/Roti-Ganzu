export type ReservationStatus =
  | "PENDING"
  | "CONFIRMED"
  | "CHECKED_IN"
  | "CHECKED_OUT"
  | "CANCELLED";

export interface ReservationGuest {
  id: string;
  fullName: string;
  email: string | null;
  phone: string;
  identityNumber: string | null;
  address?: string | null;
}

export interface ReservationRoomType {
  id: string;
  name: string;
  capacity: number;
  size?: number;
  price: string;
}

export interface ReservationRoom {
  id: string;
  roomNumber: string;
  floor: number;
  status: string;
  roomType: ReservationRoomType;
}

export interface ReservationCreator {
  id: string;
  name: string;
  role: string;
}

export interface ReservationPayment {
  id: string;
  paymentCode: string;
  amount: string;
  paymentMethod: "CASH" | "TRANSFER" | "QRIS";
  paymentType: "DEPOSIT" | "SETTLEMENT";
  paymentStatus: "SUCCESS" | "PENDING" | "FAILED";
  paymentDate: string;
  notes: string | null;
  creator: ReservationCreator;
}

export interface ReservationAdditionalCharge {
  id: string;
  description: string;
  quantity: number;
  unitPrice: string;
  totalPrice: string;
  createdAt: string;
}

export interface ReservationInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  subtotal: string;
  discount: string;
  tax: string;
  additionalCharges: string;
  totalAmount: string;
}

export interface ReservationItem {
  id: string;
  reservationCode: string;
  guestId: string;
  roomId: string;
  checkInDate: string;
  checkOutDate: string;
  numberOfGuests: number;
  numberOfNights: number;
  roomPrice: string;
  subtotal: string;
  discount: string;
  tax: string;
  totalAmount: string;
  paidAmount: string;
  remainingAmount: string;
  status: ReservationStatus;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  guest: ReservationGuest;
  room: ReservationRoom;
  creator: ReservationCreator;
  _count?: {
    payments: number;
    additionalCharges: number;
  };
}

export interface ReservationDetail extends ReservationItem {
  payments: ReservationPayment[];
  additionalCharges: ReservationAdditionalCharge[];
  invoice: ReservationInvoice | null;
}

export interface CreateReservationInput {
  guestId: string;
  roomId: string;
  checkInDate: string;
  checkOutDate: string;
  numberOfGuests: number;
  discount?: number;
  tax?: number;
  notes?: string;
}

export interface UpdateReservationInput {
  roomId?: string;
  checkInDate?: string;
  checkOutDate?: string;
  numberOfGuests?: number;
  discount?: number;
  tax?: number;
  notes?: string | null;
}

export interface UpdateReservationStatusInput {
  status: ReservationStatus;
  notes?: string;
}

export interface ReservationListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export type PaginationMeta = ReservationListMeta;

export interface ReservationListParams {
  q?: string;
  status?: ReservationStatus;
  roomId?: string;
  roomTypeId?: string;
  guestId?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface ReservationListResult {
  reservations: ReservationItem[];
  meta?: ReservationListMeta;
}

