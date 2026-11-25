import type {
  ReservationAdditionalCharge,
  ReservationStatus,
} from "./reservation";

export type CheckInOutPaymentMethod = "CASH" | "TRANSFER" | "QRIS";
export type CheckInOutPaymentType = "DEPOSIT" | "SETTLEMENT";
export type CheckInOutPaymentStatus = "SUCCESS" | "PENDING" | "FAILED";
export type RoomStatusAfterCheckOut = "CLEANING" | "AVAILABLE";

export interface CheckInOutUser {
  id: string;
  name: string;
  role: string;
}

export interface CheckInOutGuest {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  identityNumber?: string | null;
  address?: string | null;
}

export interface CheckInOutRoomType {
  id: string;
  name: string;
  capacity: number;
  price: string;
  size?: number | null;
  description?: string | null;
  facilities?: string[];
}

export interface CheckInOutRoom {
  id: string;
  roomNumber: string;
  floor: number;
  status: string;
  roomType: CheckInOutRoomType;
}

export interface CheckInOutPayment {
  id: string;
  paymentCode: string;
  amount: string;
  paymentMethod: CheckInOutPaymentMethod;
  paymentType: CheckInOutPaymentType;
  paymentStatus: CheckInOutPaymentStatus;
  paymentDate: string;
  notes?: string | null;
  creator?: CheckInOutUser | null;
}

export interface CheckInOutInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  totalAmount: string;
  subtotal?: string;
  discount?: string;
  tax?: string;
  additionalCharges?: string;
}

export interface CheckInOutReservation {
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
  additionalChargesTotal: string;
  paidAmount: string;
  remainingAmount: string;
  status: ReservationStatus;
  checkInAt: string | null;
  checkInBy: string | null;
  checkOutAt: string | null;
  checkOutBy: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  guest: CheckInOutGuest;
  room: CheckInOutRoom;
  creator?: CheckInOutUser | null;
  checkInByUser?: CheckInOutUser | null;
  checkOutByUser?: CheckInOutUser | null;
  payments: CheckInOutPayment[];
  additionalCharges: ReservationAdditionalCharge[];
  invoice: CheckInOutInvoice | null;
}

export interface BillingSummary {
  roomSubtotal: string;
  discount: string;
  tax: string;
  roomTotal: string;
  additionalChargesTotal: string;
  billedAdditionalChargesTotal: string;
  unbilledAdditionalChargesTotal: string;
  totalAmount: string;
  paidAmount: string;
  remainingAmount: string;
  overpaidAmount: string;
  isSettled: boolean;
  canCheckOut: boolean;
  requiresAdminOverride: boolean;
}

export interface CheckInEligibilityBlocker {
  code: string;
  message: string;
  statusCode: number;
}

export interface CheckInEligibility {
  canCheckIn: boolean;
  blockers: CheckInEligibilityBlocker[];
  isEarlyCheckIn: boolean;
  isLateCheckIn: boolean;
  requiresEarlyCheckInApproval: boolean;
  hotelDate: string;
}

export interface CheckInOutMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hotelDate?: string;
}

export interface CheckInOutListParams {
  q?: string;
  date?: string;
  page?: number;
  pageSize?: number;
}

export interface CheckInOutListResult {
  reservations: CheckInOutReservation[];
  meta?: CheckInOutMeta;
}

export interface CheckInDetailResult {
  reservation: CheckInOutReservation;
  eligibility: CheckInEligibility;
  summary: BillingSummary;
}

export interface CheckOutSummaryResult {
  reservation: CheckInOutReservation;
  summary: BillingSummary;
}

export interface ProcessCheckInInput {
  overrideEarlyCheckIn?: boolean;
  notes?: string;
}

export interface ProcessCheckOutInput {
  roomStatusAfter?: RoomStatusAfterCheckOut;
  overrideUnpaid?: boolean;
  notes?: string;
}
