"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarDays,
  ExternalLink,
  FileText,
  Receipt,
  RefreshCw,
  Wallet,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PaymentMethodBadge,
  PaymentStatusBadge,
} from "@/features/payments";
import { ReservationStatusBadge } from "@/features/reservations";
import { getApiErrorMessage } from "@/lib/api-error";
import {
  formatCurrency,
  formatDateOnly,
  formatDateTime,
} from "@/lib/format";
import type {
  CheckInOutReservation,
  CheckOutSummaryResult,
} from "@/types/check-in-out";

import { getCheckOutSummary } from "../api/check-in-out-api";
import { PaymentSettlementBadge } from "./payment-settlement-badge";

interface CheckOutBillingDialogProps {
  open: boolean;
  reservation: CheckInOutReservation | null;
  onOpenChange: (open: boolean) => void;
}

const paymentTypeLabels = {
  DEPOSIT: "Deposit",
  SETTLEMENT: "Pelunasan",
} as const;

function BillingRow({
  label,
  value,
  emphasis,
  muted,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
  muted?: boolean;
}) {
  return (
    <div
      className={
        emphasis
          ? "flex items-center justify-between gap-3 border-t pt-2 text-sm font-semibold"
          : "flex items-center justify-between gap-3 text-xs"
      }
    >
      <span className="text-muted-foreground">{label}</span>
      <span
        className={
          muted ? "text-right text-muted-foreground" : "text-right font-mono"
        }
      >
        {value}
      </span>
    </div>
  );
}

export function CheckOutBillingDialog({
  open,
  reservation,
  onOpenChange,
}: CheckOutBillingDialogProps) {
  if (!open || !reservation) return null;

  return (
    <CheckOutBillingContent
      key={reservation.id}
      reservation={reservation}
      onOpenChange={onOpenChange}
    />
  );
}

function CheckOutBillingContent({
  reservation,
  onOpenChange,
}: Omit<CheckOutBillingDialogProps, "open"> & {
  reservation: CheckInOutReservation;
}) {
  const [detail, setDetail] = useState<CheckOutSummaryResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const result = await getCheckOutSummary(reservation.id);
        if (active) setDetail(result);
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          getApiErrorMessage(error, "Gagal memuat detail tagihan check-out."),
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [reservation.id, refreshKey]);

  if (isLoading && !detail) {
    return (
      <Dialog
        open={true}
        onOpenChange={onOpenChange}
        title="Detail Tagihan Check-Out"
        description={`Memuat tagihan reservasi ${reservation.reservationCode}.`}
        size="lg"
        footer={
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
        }
      >
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      </Dialog>
    );
  }

  if (errorMessage || !detail) {
    return (
      <Dialog
        open={true}
        onOpenChange={onOpenChange}
        title="Detail Tagihan Check-Out"
        description="Ringkasan tagihan tidak dapat dimuat."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Tutup
            </Button>
            <Button
              type="button"
              onClick={() => setRefreshKey((key) => key + 1)}
            >
              <RefreshCw aria-hidden="true" />
              Coba Lagi
            </Button>
          </>
        }
      >
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertTitle>Gagal memuat tagihan</AlertTitle>
          <AlertDescription>
            {errorMessage ?? "Reservasi tidak ditemukan."}
          </AlertDescription>
        </Alert>
      </Dialog>
    );
  }

  const { summary } = detail;
  const chargesTotal = reservation.additionalCharges.reduce(
    (total, charge) => total + Number(charge.totalPrice),
    0,
  );
  const successfulPayments = reservation.payments.filter(
    (payment) => payment.paymentStatus === "SUCCESS",
  );

  return (
    <Dialog
      open={true}
      onOpenChange={onOpenChange}
      title="Detail Tagihan Check-Out"
      description={`${reservation.reservationCode} · ${reservation.guest.fullName}`}
      size="lg"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
          {reservation.invoice ? (
            <Button asChild>
              <Link href={`/dashboard/invoices/${reservation.invoice.id}`}>
                <FileText aria-hidden="true" />
                Lihat Invoice
              </Link>
            </Button>
          ) : (
            <Button asChild>
              <Link href={`/dashboard/reservations/${reservation.id}`}>
                <ExternalLink aria-hidden="true" />
                Buka Reservasi
              </Link>
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <ReservationStatusBadge status={reservation.status} />
            <PaymentSettlementBadge remainingAmount={summary.remainingAmount} />
          </div>
          {reservation.invoice ? (
            <span className="font-mono text-xs text-muted-foreground">
              {reservation.invoice.invoiceNumber}
            </span>
          ) : (
            <Badge variant="outline" className="text-[10px]">
              Invoice belum terbit
            </Badge>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Tamu
            </p>
            <p className="mt-1 font-semibold text-foreground">
              {reservation.guest.fullName}
            </p>
            <p className="text-xs text-muted-foreground">
              {reservation.guest.phone}
              {reservation.guest.email ? ` · ${reservation.guest.email}` : ""}
            </p>
          </div>
          <div className="rounded-xl border p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Kamar & Jadwal
            </p>
            <p className="mt-1 font-semibold text-foreground">
              Kamar {reservation.room.roomNumber} ·{" "}
              {reservation.room.roomType.name}
            </p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              {formatDateOnly(reservation.checkInDate)} —{" "}
              {formatDateOnly(reservation.checkOutDate)} ·{" "}
              {reservation.numberOfNights} malam
            </p>
          </div>
        </div>

        <div className="rounded-xl border p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-sm font-semibold">
              <Wallet className="size-4 text-muted-foreground" aria-hidden="true" />
              Rincian Tagihan
            </p>
            <Badge variant="outline" className="text-[10px]">
              {summary.isSettled ? "Lunas" : "Belum lunas"}
            </Badge>
          </div>
          <div className="space-y-2">
            <BillingRow
              label="Subtotal kamar"
              value={formatCurrency(summary.roomSubtotal)}
            />
            {Number(summary.discount) > 0 ? (
              <BillingRow
                label="Diskon"
                value={`-${formatCurrency(summary.discount)}`}
              />
            ) : null}
            {Number(summary.tax) > 0 ? (
              <BillingRow label="Pajak" value={formatCurrency(summary.tax)} />
            ) : null}
            <BillingRow
              label="Total kamar"
              value={formatCurrency(summary.roomTotal)}
            />
            <BillingRow
              label={`Biaya tambahan (${reservation.additionalCharges.length} item)`}
              value={formatCurrency(summary.additionalChargesTotal)}
            />
            {Number(summary.unbilledAdditionalChargesTotal) > 0 ? (
              <BillingRow
                label="Biaya tambahan belum ditagihkan"
                value={formatCurrency(
                  summary.unbilledAdditionalChargesTotal,
                )}
                muted
              />
            ) : null}
            <BillingRow
              label="Total tagihan"
              value={formatCurrency(summary.totalAmount)}
              emphasis
            />
            <BillingRow
              label="Sudah dibayar"
              value={formatCurrency(summary.paidAmount)}
            />
            <BillingRow
              label="Sisa tagihan"
              value={formatCurrency(summary.remainingAmount)}
            />
            {Number(summary.overpaidAmount) > 0 ? (
              <BillingRow
                label="Kelebihan bayar"
                value={formatCurrency(summary.overpaidAmount)}
                muted
              />
            ) : null}
          </div>

          {!summary.isSettled ? (
            <Alert variant="warning" className="mt-3">
              <AlertCircle aria-hidden="true" />
              <AlertTitle>Tagihan belum lunas</AlertTitle>
              <AlertDescription>
                Sisa tagihan {formatCurrency(summary.remainingAmount)} harus
                dilunasi sebelum check-out, kecuali Admin memberikan override.
              </AlertDescription>
            </Alert>
          ) : null}
        </div>

        <div className="rounded-xl border p-4">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Receipt className="size-4 text-muted-foreground" aria-hidden="true" />
            Pembayaran
          </p>
          {reservation.payments.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Belum ada pembayaran yang tercatat untuk reservasi ini.
            </p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[32rem] text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-1.5 pr-3 font-medium">Kode</th>
                    <th className="py-1.5 pr-3 font-medium">Tanggal</th>
                    <th className="py-1.5 pr-3 font-medium">Metode</th>
                    <th className="py-1.5 pr-3 font-medium">Jenis</th>
                    <th className="py-1.5 pr-3 font-medium">Status</th>
                    <th className="py-1.5 text-right font-medium">Nominal</th>
                  </tr>
                </thead>
                <tbody>
                  {reservation.payments.map((payment) => (
                    <tr key={payment.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono text-[11px]">
                        {payment.paymentCode}
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {formatDateTime(payment.paymentDate)}
                      </td>
                      <td className="py-2 pr-3">
                        <PaymentMethodBadge
                          method={payment.paymentMethod}
                          className="text-[10px]"
                        />
                      </td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {paymentTypeLabels[payment.paymentType]}
                      </td>
                      <td className="py-2 pr-3">
                        <PaymentStatusBadge
                          status={payment.paymentStatus}
                          className="text-[10px]"
                        />
                      </td>
                      <td className="py-2 text-right font-mono font-semibold">
                        {formatCurrency(payment.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-2 flex items-center justify-between gap-3 border-t pt-2 text-xs">
            <span className="text-muted-foreground">
              Total pembayaran berhasil ({successfulPayments.length})
            </span>
            <span className="font-mono font-semibold text-foreground">
              {formatCurrency(
                successfulPayments.reduce(
                  (total, payment) => total + Number(payment.amount),
                  0,
                ),
              )}
            </span>
          </div>
        </div>

        <div className="rounded-xl border p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Additional Charges</p>
            <Badge variant="outline" className="text-[10px]">
              {reservation.additionalCharges.length} item
            </Badge>
          </div>
          {reservation.additionalCharges.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Tidak ada biaya tambahan pada reservasi ini.
            </p>
          ) : (
            <ul className="mt-2 divide-y text-xs">
              {reservation.additionalCharges.map((charge) => (
                <li
                  key={charge.id}
                  className="flex items-center justify-between gap-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-foreground">
                      {charge.description}
                    </span>
                    <span className="text-muted-foreground">
                      {charge.quantity} × {formatCurrency(charge.unitPrice)}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono font-semibold">
                    {formatCurrency(charge.totalPrice)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex items-center justify-between gap-3 border-t pt-2 text-xs">
            <span className="text-muted-foreground">Total biaya tambahan</span>
            <span className="font-mono font-semibold text-foreground">
              {formatCurrency(chargesTotal)}
            </span>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
