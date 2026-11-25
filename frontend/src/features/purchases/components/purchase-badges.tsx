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
  const styles: Record<PurchaseStatus, string> = {
    DRAFT:
      "border-stone-400/40 bg-stone-500/10 text-stone-700 dark:text-stone-300",
    ORDERED:
      "border-sky-600/30 bg-sky-500/10 text-sky-800 dark:text-sky-300",
    PARTIALLY_RECEIVED:
      "border-amber-600/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
    RECEIVED:
      "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    CANCELLED:
      "border-rose-600/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  };

  return (
    <Badge variant="outline" className={`text-[11px] font-medium ${styles[status]}`}>
      {PURCHASE_STATUS_LABELS[status]}
    </Badge>
  );
}

export function PurchasePaymentStatusBadge({
  status,
}: {
  status: PurchasePaymentStatus;
}) {
  const styles: Record<PurchasePaymentStatus, string> = {
    UNPAID:
      "border-rose-600/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    PARTIALLY_PAID:
      "border-amber-600/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
    PAID: "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  };

  return (
    <Badge variant="outline" className={`text-[11px] font-medium ${styles[status]}`}>
      {PURCHASE_PAYMENT_STATUS_LABELS[status]}
    </Badge>
  );
}
