"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CalendarDays,
  CircleCheck,
  ExternalLink,
  RefreshCw,
  Users,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  type DialogProps,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { getCheckInDetail } from "@/features/check-in-out/api/check-in-out-api";
import { ReservationStatusBadge } from "@/features/reservations";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateOnly } from "@/lib/format";
import type { CheckInDetailResult } from "@/types/check-in-out";

import { PaymentSettlementBadge } from "./payment-settlement-badge";

interface CheckInDetailDialogProps {
  open: boolean;
  reservationId: string | null;
  onOpenChange: (open: boolean) => void;
}

function SummaryRow({
  label,
  value,
  emphasis,
}: {
  label: string;
  value: string;
  emphasis?: boolean;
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
      <span className="text-right font-mono text-foreground">{value}</span>
    </div>
  );
}

export function CheckInDetailDialog({
  open,
  reservationId,
  onOpenChange,
}: CheckInDetailDialogProps) {
  if (!open || !reservationId) return null;

  return (
    <CheckInDetailContent
      key={reservationId}
      reservationId={reservationId}
      onOpenChange={onOpenChange}
    />
  );
}

function CheckInDetailContent({
  reservationId,
  onOpenChange,
}: Pick<CheckInDetailDialogProps, "reservationId" | "onOpenChange"> & {
  reservationId: string;
}) {
  const [detail, setDetail] = useState<CheckInDetailResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage(null);

      try {
        const result = await getCheckInDetail(reservationId);
        if (active) setDetail(result);
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          getApiErrorMessage(
            error,
            "Gagal memuat detail reservasi untuk check-in.",
          ),
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [reservationId, refreshKey]);

  const dialogProps: Pick<DialogProps, "open" | "onOpenChange"> = {
    open: true,
    onOpenChange,
  };

  if (loading && !detail) {
    return (
      <Dialog
        {...dialogProps}
        title="Detail Check-In"
        description="Memuat data reservasi, kelayakan, dan tagihan."
        size="lg"
        footer={
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
        }
      >
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      </Dialog>
    );
  }

  if (errorMessage || !detail) {
    return (
      <Dialog
        {...dialogProps}
        title="Detail Check-In"
        description="Detail reservasi tidak dapat dimuat."
        size="md"
        footer={
          <>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Tutup
            </Button>
            <Button type="button" onClick={() => setRefreshKey((key) => key + 1)}>
              <RefreshCw aria-hidden="true" />
              Coba Lagi
            </Button>
          </>
        }
      >
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertTitle>Gagal memuat detail</AlertTitle>
          <AlertDescription>
            {errorMessage ?? "Reservasi tidak ditemukan."}
          </AlertDescription>
        </Alert>
      </Dialog>
    );
  }

  const { reservation, eligibility, summary } = detail;

  return (
    <Dialog
      {...dialogProps}
      title="Detail Check-In"
      description={`${reservation.reservationCode} · ${reservation.guest.fullName}`}
      size="lg"
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
          <Button asChild>
            <Link href={`/dashboard/reservations/${reservation.id}`}>
              <ExternalLink aria-hidden="true" />
              Buka Reservasi
            </Link>
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 p-3">
          <div className="flex items-center gap-2">
            <ReservationStatusBadge status={reservation.status} />
            <PaymentSettlementBadge remainingAmount={summary.remainingAmount} />
          </div>
          <span className="text-xs text-muted-foreground">
            Tanggal hotel: {eligibility.hotelDate}
          </span>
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
              Kamar
            </p>
            <p className="mt-1 font-semibold text-foreground">
              Kamar {reservation.room.roomNumber} ·{" "}
              {reservation.room.roomType.name}
            </p>
            <p className="text-xs text-muted-foreground">
              Lantai {reservation.room.floor} · Status kamar{" "}
              {reservation.room.status}
            </p>
          </div>
        </div>

        <div className="grid gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-xl border p-3">
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              Check-In
            </p>
            <p className="mt-1 font-semibold text-foreground">
              {formatDateOnly(reservation.checkInDate)}
            </p>
          </div>
          <div className="rounded-xl border p-3">
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              Check-Out
            </p>
            <p className="mt-1 font-semibold text-foreground">
              {formatDateOnly(reservation.checkOutDate)}
            </p>
          </div>
          <div className="rounded-xl border p-3">
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <Users className="size-3.5" aria-hidden="true" />
              Tamu & Durasi
            </p>
            <p className="mt-1 font-semibold text-foreground">
              {reservation.numberOfGuests} tamu · {reservation.numberOfNights}{" "}
              malam
            </p>
          </div>
        </div>

        {eligibility.blockers.length > 0 ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>Belum dapat check-in</AlertTitle>
            <AlertDescription>
              <ul className="list-disc space-y-1 pl-4">
                {eligibility.blockers.map((blocker) => (
                  <li key={blocker.code}>{blocker.message}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : (
          <Alert variant="success">
            <CircleCheck aria-hidden="true" />
            <AlertTitle>Reservasi siap check-in</AlertTitle>
            <AlertDescription>
              Kamar dan status reservasi memenuhi syarat untuk diproses.
            </AlertDescription>
          </Alert>
        )}

        {eligibility.isEarlyCheckIn ? (
          <Alert variant="warning">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>Early check-in</AlertTitle>
            <AlertDescription>
              Tanggal check-in reservasi belum tiba. Persetujuan Admin
              diperlukan untuk memproses check-in lebih awal.
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="rounded-xl border p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">Ringkasan Tagihan</p>
            <Badge variant="outline" className="text-[10px]">
              {summary.isSettled ? "Lunas" : "Belum lunas"}
            </Badge>
          </div>
          <div className="space-y-2">
            <SummaryRow
              label="Biaya kamar"
              value={formatCurrency(summary.roomTotal)}
            />
            {Number(summary.discount) > 0 ? (
              <SummaryRow
                label="Diskon"
                value={`-${formatCurrency(summary.discount)}`}
              />
            ) : null}
            {Number(summary.tax) > 0 ? (
              <SummaryRow label="Pajak" value={formatCurrency(summary.tax)} />
            ) : null}
            <SummaryRow
              label={`Biaya tambahan (${reservation.additionalCharges.length})`}
              value={formatCurrency(summary.additionalChargesTotal)}
            />
            <SummaryRow
              label="Total tagihan"
              value={formatCurrency(summary.totalAmount)}
              emphasis
            />
            <SummaryRow
              label="Sudah dibayar"
              value={formatCurrency(summary.paidAmount)}
            />
            <SummaryRow
              label="Sisa tagihan"
              value={formatCurrency(summary.remainingAmount)}
            />
          </div>
        </div>

        {reservation.additionalCharges.length > 0 ? (
          <div className="rounded-xl border p-4">
            <p className="text-sm font-semibold">Additional Charges</p>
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
          </div>
        ) : null}

        {reservation.notes ? (
          <div className="rounded-xl border bg-muted/20 p-3 text-xs">
            <p className="font-semibold text-foreground">Catatan reservasi</p>
            <p className="mt-1 whitespace-pre-line text-muted-foreground">
              {reservation.notes}
            </p>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
