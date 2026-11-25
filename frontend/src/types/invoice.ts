import type { PaginationMeta } from "./reservation";

export interface InvoiceReservationGuest {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  idCardNumber?: string | null;
  address?: string | null;
}

export interface InvoiceReservationRoom {
  id: string;
  roomNumber: string;
  roomType: {
    id?: string;
    name: string;
    basePrice?: number | string;
    capacity?: number;
  };
}

export interface InvoicePaymentItem {
  id: string;
  paymentCode: string;
  amount: number | string;
  paymentMethod: "CASH" | "TRANSFER" | "DEBIT_CARD" | "CREDIT_CARD" | "QRIS";
  status: "PENDING" | "SUCCESS" | "FAILED";
  paymentDate: string;
  notes: string | null;
  creator?: {
    id: string;
    name: string;
    role: string;
  } | null;
}

export interface InvoiceAdditionalChargeItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number | string;
  totalPrice: number | string;
  createdAt: string;
}

export interface InvoiceSummaryReservation {
  id: string;
  reservationCode: string;
  checkInDate: string;
  checkOutDate: string;
  status: string;
  paidAmount: number | string;
  remainingAmount: number | string;
  guest: InvoiceReservationGuest;
  room: InvoiceReservationRoom;
}

export interface InvoiceSummaryItem {
  id: string;
  invoiceNumber: string;
  reservationId: string;
  invoiceDate: string;
  subtotal: number | string;
  discount: number | string;
  tax: number | string;
  additionalCharges: number | string;
  totalAmount: number | string;
  createdAt: string;
  updatedAt: string;
  reservation: InvoiceSummaryReservation;
}

export interface InvoiceDetailReservation extends InvoiceSummaryReservation {
  numGuests: number;
  notes: string | null;
  creator?: {
    id: string;
    name: string;
    role: string;
  } | null;
  payments: InvoicePaymentItem[];
  additionalCharges: InvoiceAdditionalChargeItem[];
}

export interface InvoiceDetail {
  id: string;
  invoiceNumber: string;
  reservationId: string;
  invoiceDate: string;
  subtotal: number | string;
  discount: number | string;
  tax: number | string;
  additionalCharges: number | string;
  totalAmount: number | string;
  createdAt: string;
  updatedAt: string;
  reservation: InvoiceDetailReservation;
}

export interface CreateInvoiceInput {
  reservationId: string;
}

export interface InvoiceListParams {
  q?: string;
  reservationId?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface InvoiceListResponse {
  invoices: InvoiceSummaryItem[];
  meta: PaginationMeta;
}

