"use client";

import {
  Ban,
  PackageCheck,
  Pencil,
  Send,
  Wallet,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  formatCurrency,
  formatDateOnly,
  formatDateTime,
  formatNumber,
} from "@/lib/format";
import type { PurchaseRecord } from "@/types/purchase";

import {
  PAYMENT_METHOD_LABELS,
  PurchasePaymentStatusBadge,
  PurchaseStatusBadge,
} from "./purchase-badges";

interface PurchaseDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  purchase: PurchaseRecord | null;
  onEdit: (purchase: PurchaseRecord) => void;
  onMarkOrdered: (purchase: PurchaseRecord) => void;
  onReceive: (purchase: PurchaseRecord) => void;
  onPay: (purchase: PurchaseRecord) => void;
  onCancel: (purchase: PurchaseRecord) => void;
}

export function PurchaseDetailDialog({
  open,
  onOpenChange,
  purchase,
  onEdit,
  onMarkOrdered,
  onReceive,
  onPay,
  onCancel,
}: PurchaseDetailDialogProps) {
  if (!purchase) return null;

  const canEdit =
    (purchase.status === "DRAFT" || purchase.status === "ORDERED") &&
    purchase.receipts.length === 0;
  const canOrder = purchase.status === "DRAFT";
  const canReceive =
    purchase.status === "ORDERED" || purchase.status === "PARTIALLY_RECEIVED";
  const canPay =
    purchase.status !== "CANCELLED" &&
    purchase.paymentStatus !== "PAID" &&
    purchase.remainingAmount > 0;
  const canCancel =
    (purchase.status === "DRAFT" || purchase.status === "ORDERED") &&
    purchase.receipts.length === 0 &&
    purchase.paidAmount <= 0;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={`Detail Pembelian ${purchase.purchaseNumber}`}
      description={`Dibuat oleh ${purchase.creator.name} · ${formatDateTime(purchase.purchaseDate)}`}
    >
      <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1 text-sm">
        {/* Header Ringkas & Status */}
        <div className="grid gap-3 rounded-xl border bg-secondary/25 p-3.5 sm:grid-cols-2">
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Supplier</p>
            <p className="font-semibold text-foreground">
              {purchase.supplier.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {purchase.supplier.contactPerson
                ? `Kontak: ${purchase.supplier.contactPerson} · `
                : ""}
              {purchase.supplier.phone}
            </p>
            {purchase.expectedDate ? (
              <p className="text-xs text-muted-foreground">
                Estimasi kirim: {formatDateOnly(purchase.expectedDate)}
              </p>
            ) : null}
          </div>

          <div className="space-y-2 sm:text-right">
            <div className="flex flex-wrap gap-1.5 sm:justify-end">
              <PurchaseStatusBadge status={purchase.status} />
              <PurchasePaymentStatusBadge status={purchase.paymentStatus} />
            </div>
            <div className="space-y-0.5 text-xs tabular-nums">
              <p>
                Total Tagihan:{" "}
                <strong className="text-foreground">
                  {formatCurrency(purchase.totalAmount)}
                </strong>
              </p>
              <p>
                Sudah Dibayar:{" "}
                <strong className="text-emerald-700">
                  {formatCurrency(purchase.paidAmount)}
                </strong>
              </p>
              <p>
                Sisa Tagihan:{" "}
                <strong className="text-primary">
                  {formatCurrency(purchase.remainingAmount)}
                </strong>
              </p>
            </div>
          </div>

          {purchase.notes ? (
            <div className="border-t border-border/60 pt-2 text-xs sm:col-span-2">
              <span className="font-medium text-muted-foreground">Catatan: </span>
              <span>{purchase.notes}</span>
            </div>
          ) : null}

          {purchase.status === "CANCELLED" && purchase.cancelReason ? (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-800 dark:text-rose-200 sm:col-span-2">
              <strong>Alasan Pembatalan:</strong> {purchase.cancelReason}
            </div>
          ) : null}
        </div>

        {/* Tombol Aksi Cepat */}
        <div className="flex flex-wrap gap-2">
          {canOrder ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onMarkOrdered(purchase)}
              className="gap-1.5 text-xs"
            >
              <Send className="size-3.5" aria-hidden="true" />
              Tandai Dipesan (ORDERED)
            </Button>
          ) : null}
          {canReceive ? (
            <Button
              size="sm"
              onClick={() => onReceive(purchase)}
              className="gap-1.5 text-xs"
            >
              <PackageCheck className="size-3.5" aria-hidden="true" />
              Terima Barang
            </Button>
          ) : null}
          {canPay ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onPay(purchase)}
              className="gap-1.5 text-xs"
            >
              <Wallet className="size-3.5" aria-hidden="true" />
              Catat Pembayaran
            </Button>
          ) : null}
          {canEdit ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onEdit(purchase)}
              className="gap-1.5 text-xs"
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit Pembelian
            </Button>
          ) : null}
          {canCancel ? (
            <Button
              size="sm"
              variant="destructive"
              onClick={() => onCancel(purchase)}
              className="gap-1.5 text-xs"
            >
              <Ban className="size-3.5" aria-hidden="true" />
              Batalkan Pembelian
            </Button>
          ) : null}
        </div>

        {/* Detail Barang */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Daftar Barang ({purchase.items.length}) — Diterima{" "}
            {formatNumber(purchase.totalReceivedQuantity)} /{" "}
            {formatNumber(purchase.totalOrderedQuantity)} unit
          </h4>
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-xs">
              <thead className="border-b bg-secondary/40 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Produk</th>
                  <th className="px-3 py-2 text-right font-medium">Dipesan</th>
                  <th className="px-3 py-2 text-right font-medium">Diterima</th>
                  <th className="px-3 py-2 text-right font-medium">Sisa</th>
                  <th className="px-3 py-2 text-right font-medium">Harga Beli</th>
                  <th className="px-3 py-2 text-right font-medium">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {purchase.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-foreground">
                        {item.productName}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.productSku} · {item.unit}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatNumber(item.orderedQuantity)}
                    </td>
                    <td className="px-3 py-2 text-right font-medium text-emerald-700 tabular-nums">
                      {formatNumber(item.receivedQuantity)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatNumber(item.remainingQuantity)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatCurrency(item.unitCost)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {formatCurrency(item.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Riwayat Penerimaan Barang */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Riwayat Penerimaan Barang ({purchase.receipts.length})
          </h4>
          {purchase.receipts.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-3 text-xs text-muted-foreground">
              Belum ada penerimaan barang untuk pembelian ini.
            </p>
          ) : (
            <div className="space-y-2">
              {purchase.receipts.map((receipt) => (
                <div
                  key={receipt.id}
                  className="rounded-xl border bg-card p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                    <div>
                      <span className="font-semibold text-foreground">
                        {receipt.receiptNumber}
                      </span>
                      <span className="ml-2 text-muted-foreground">
                        oleh {receipt.receiver.name}
                      </span>
                    </div>
                    <span className="text-muted-foreground">
                      {formatDateTime(receipt.receivedAt)}
                    </span>
                  </div>
                  <div className="mt-2 space-y-1">
                    {receipt.items.map((ri) => (
                      <div
                        key={ri.id}
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span>
                          {ri.productName} ({ri.productSku})
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          <strong className="text-emerald-700">
                            +{formatNumber(ri.quantityReceived)} {ri.unit}
                          </strong>{" "}
                          · Stok: {formatNumber(ri.stockBefore)} →{" "}
                          <strong>{formatNumber(ri.stockAfter)}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                  {receipt.notes ? (
                    <p className="mt-2 border-t pt-1.5 text-[11px] text-muted-foreground">
                      Catatan: {receipt.notes}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Riwayat Pembayaran */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Riwayat Pembayaran ({purchase.payments.length})
          </h4>
          {purchase.payments.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-3 text-xs text-muted-foreground">
              Belum ada pembayaran tercatat untuk pembelian ini.
            </p>
          ) : (
            <div className="space-y-2">
              {purchase.payments.map((pay) => (
                <div
                  key={pay.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-foreground">
                      {pay.paymentNumber} · {PAYMENT_METHOD_LABELS[pay.method]}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatDateTime(pay.paidAt)} · Dicatat oleh{" "}
                      {pay.creator.name}
                      {pay.referenceNumber ? ` · Ref: ${pay.referenceNumber}` : ""}
                    </p>
                    {pay.notes ? (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Catatan: {pay.notes}
                      </p>
                    ) : null}
                  </div>
                  <p className="font-bold text-emerald-700 tabular-nums">
                    {formatCurrency(pay.amount)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
