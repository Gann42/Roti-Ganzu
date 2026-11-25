export type PaymentMethod = "CASH" | "TRANSFER" | "QRIS";
export type PaymentType = "DEPOSIT" | "SETTLEMENT";
export type PaymentStatus = "SUCCESS" | "PENDING" | "FAILED";

export interface PaymentCreator {
  id: string;
  name: string;
  role: string;
}

export interface PaymentReservationSummary {
  id: string;
  reservationCode: string;
  status: string;
  totalAmount: string;
  paidAmount: string;
  remainingAmount: string;
  guest: {
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
  };
  room: {
    id: string;
    roomNumber: string;
    roomType: {
      name: string;
    };
  };
}

export interface PaymentItem {
  id: string;
  paymentCode: string;
  reservationId: string;
  amount: string;
  paymentMethod: PaymentMethod;
  paymentType: PaymentType;
  paymentStatus: PaymentStatus;
  paymentDate: string;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  reservation: PaymentReservationSummary;
  creator: PaymentCreator;
}

export interface CreatePaymentInput {
  reservationId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentType: PaymentType;
  paymentStatus?: PaymentStatus;
  notes?: string;
  paymentDate?: string;
}

export interface UpdatePaymentStatusInput {
  paymentStatus: PaymentStatus;
  notes?: string;
}

export interface PaymentListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaymentListParams {
  q?: string;
  reservationId?: string;
  paymentMethod?: PaymentMethod;
  paymentType?: PaymentType;
  paymentStatus?: PaymentStatus;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

