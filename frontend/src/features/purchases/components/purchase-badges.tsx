"use client";

import { Badge } from "@/components/ui/badge";
import type { PurchasePaymentStatus, PurchaseStatus } from "@/types/purchase";
import type { PaymentMethod } from "@/types/sale";

export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  DRAFT: "Draft",
  ORDERED: "Dipesan (Ordered)",
  PARTIALLY_RECEIVED: "Diterima Sebagian",
  RECEIVED: "Diterima Penuh",
  CANCELLED: "Dibatalkan",
};

export const PURCHASE_PAYMENT_STATUS_LABELS: Record<
  PurchasePaymentStatus,
  string
> = {
  UNPAID: "Belum Dibayar",
  PARTIALLY_PAID: "Dibayar Sebagian",
  PAID: "Lunas",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Tunai (Cash)",
  TRANSFER: "Transfer Bank",
  QRIS: "QRIS",
  DEBIT: "Kartu Debit",
};

export function PurchaseStatusBadge({ status }: { status: PurchaseStatus }) {
  const variants: Record<
    PurchaseStatus,
    { variant: "muted" | "outline" | "warning" | "success" | "danger"; className?: string }
  > = {
    DRAFT: { variant: "muted" },
    ORDERED: {
      variant: "outline",
      className: "border-primary/25 bg-primary/[0.06] text-primary",
    },
    PARTIALLY_RECEIVED: { variant: "warning" },
    RECEIVED: { variant: "success" },
    CANCELLED: { variant: "danger" },
  };

  const cfg = variants[status];
  return (
    <Badge variant={cfg.variant} className={cfg.className}>
      {PURCHASE_STATUS_LABELS[status]}
    </Badge>
  );
}

export function PurchasePaymentStatusBadge({
  status,
}: {
  status: PurchasePaymentStatus;
}) {
  const variants: Record<PurchasePaymentStatus, "danger" | "warning" | "success"> = {
    UNPAID: "danger",
    PARTIALLY_PAID: "warning",
    PAID: "success",
  };

  return (
    <Badge variant={variants[status]}>
      {PURCHASE_PAYMENT_STATUS_LABELS[status]}
    </Badge>
  );
}
