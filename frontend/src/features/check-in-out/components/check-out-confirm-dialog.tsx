"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CircleCheck,
  LoaderCircle,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateOnly } from "@/lib/format";
import type {
  CheckInOutReservation,
  CheckOutSummaryResult,
  RoomStatusAfterCheckOut,
} from "@/types/check-in-out";

import { getCheckOutSummary, processCheckOut } from "../api/check-in-out-api";
import { PaymentSettlementBadge } from "./payment-settlement-badge";

interface CheckOutConfirmDialogProps {
  open: boolean;
  reservation: CheckInOutReservation | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: (reservation: CheckInOutReservation) => void;
}

export function CheckOutConfirmDialog({
  open,
  reservation,
  onOpenChange,
  onSuccess,
}: CheckOutConfirmDialogProps) {
  if (!open || !reservation) return null;

  return (
    <CheckOutConfirmContent
      key={reservation.id}
      reservation={reservation}
      onOpenChange={onOpenChange}
      onSuccess={onSuccess}
    />
  );
}

function CheckOutConfirmContent({
  reservation,
  onOpenChange,
  onSuccess,
}: Omit<CheckOutConfirmDialogProps, "open"> & {
  reservation: CheckInOutReservation;
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const [detail, setDetail] = useState<CheckOutSummaryResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [roomStatusAfter, setRoomStatusAfter] =
    useState<RoomStatusAfterCheckOut>("CLEANING");
  const [overrideUnpaid, setOverrideUnpaid] = useState(false);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setIsLoading(true);
      setLoadError(null);

      try {
        const result = await getCheckOutSummary(reservation.id);
        if (active) setDetail(result);
      } catch (error) {
        if (!active) return;
        setLoadError(
          getApiErrorMessage(
            error,
            "Gagal memuat ringkasan tagihan check-out.",
          ),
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

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detail) return;

    setSubmitError(null);

    const hasUnpaidBalance = !detail.summary.isSettled;

    if (hasUnpaidBalance) {
      if (!overrideUnpaid) {
        setSubmitError(
          "Sisa tagihan belum lunas. Lunasi tagihan terlebih dahulu atau aktifkan override Admin.",
        );
        return;
      }

      if (!isAdmin) {
        setSubmitError(
          "Hanya Admin yang berhak melakukan override tagihan belum lunas.",
        );
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const updated = await processCheckOut(reservation.id, {
        roomStatusAfter,
        overrideUnpaid: hasUnpaidBalance ? overrideUnpaid : false,
        notes: notes.trim() || undefined,
      });
      onSuccess(updated);
      onOpenChange(false);
    } catch (error) {
      setSubmitError(
        getApiErrorMessage(error, "Gagal memproses check-out reservasi."),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading && !detail) {
    return (
      <Dialog
        open={true}
        onOpenChange={onOpenChange}
        title="Konfirmasi Check-Out"
        description={`Memeriksa tagihan reservasi ${reservation.reservationCode}.`}
        size="lg"
        footer={
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Batal
          </Button>
        }
      >
        <div className="space-y-3">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      </Dialog>
    );
  }

  if (loadError || !detail) {
    return (
      <Dialog
        open={true}
        onOpenChange={onOpenChange}
        title="Konfirmasi Check-Out"
        description="Ringkasan tagihan tidak dapat diperiksa."
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Batal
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
            {loadError ?? "Reservasi tidak ditemukan."}
          </AlertDescription>
        </Alert>
      </Dialog>
    );
  }

  const { summary } = detail;
  const hasUnpaidBalance = !summary.isSettled;
  const requiresOverride =
    hasUnpaidBalance && (!isAdmin || !overrideUnpaid);

  return (
    <Dialog
      open={true}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) onOpenChange(nextOpen);
      }}
      title="Konfirmasi Check-Out"
      description={`${reservation.reservationCode} · ${reservation.guest.fullName}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {submitError ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>Check-out belum dapat diproses</AlertTitle>
            <AlertDescription>{submitError}</AlertDescription>
          </Alert>
        ) : null}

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
              Lantai {reservation.room.floor} · {reservation.numberOfGuests}{" "}
              tamu
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/30 p-3 text-xs">
          <CalendarDays
            className="size-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="font-medium text-foreground">
            {formatDateOnly(reservation.checkInDate)} —{" "}
            {formatDateOnly(reservation.checkOutDate)}
          </span>
          <span className="text-muted-foreground">
            ({reservation.numberOfNights} malam)
          </span>
          <span className="ml-auto">
            <PaymentSettlementBadge remainingAmount={summary.remainingAmount} />
          </span>
        </div>

        <div className="rounded-xl border p-3 text-xs">
          <div className="flex items-center justify-between gap-3 py-1">
            <span className="text-muted-foreground">Total tagihan</span>
            <span className="font-mono font-semibold text-foreground">
              {formatCurrency(summary.totalAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 py-1">
            <span className="text-muted-foreground">Sudah dibayar</span>
            <span className="font-mono text-foreground">
              {formatCurrency(summary.paidAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 border-t pt-2 text-sm font-semibold">
            <span className="text-muted-foreground">Sisa tagihan</span>
            <span className="font-mono text-foreground">
              {formatCurrency(summary.remainingAmount)}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {reservation.additionalCharges.length} biaya tambahan ·{" "}
            {formatCurrency(summary.additionalChargesTotal)}
          </p>
        </div>

        {hasUnpaidBalance ? (
          <Alert variant="warning">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle>Tagihan belum lunas</AlertTitle>
            <AlertDescription>
              Terdapat sisa tagihan {formatCurrency(summary.remainingAmount)}.
              Proses check-out diblokir sampai tagihan dilunasi atau Admin
              memberikan override.
            </AlertDescription>
          </Alert>
        ) : (
          <Alert variant="success">
            <CircleCheck aria-hidden="true" />
            <AlertTitle>Tagihan lunas</AlertTitle>
            <AlertDescription>
              Seluruh tagihan telah dibayar. Check-out dapat diproses.
            </AlertDescription>
          </Alert>
        )}

        {hasUnpaidBalance ? (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
            <input
              type="checkbox"
              checked={overrideUnpaid}
              onChange={(event) => setOverrideUnpaid(event.target.checked)}
              disabled={!isAdmin || isSubmitting}
              className="mt-0.5 size-4 shrink-0 accent-primary disabled:cursor-not-allowed"
            />
            <span>
              <span className="flex items-center gap-1.5 font-semibold text-foreground">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Override tagihan belum lunas
              </span>
              <span className="mt-0.5 block text-muted-foreground">
                {isAdmin
                  ? "Izinkan check-out meskipun masih ada sisa tagihan. Tindakan ini tercatat di activity log."
                  : "Hanya Admin yang dapat memberikan override. Hubungi Admin atau lunasi tagihan terlebih dahulu."}
              </span>
            </span>
          </label>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="check-out-room-status">
              Status Kamar Setelah Check-Out
            </Label>
            <Select
              id="check-out-room-status"
              value={roomStatusAfter}
              onChange={(event) =>
                setRoomStatusAfter(
                  event.target.value as RoomStatusAfterCheckOut,
                )
              }
              disabled={isSubmitting}
            >
              <option value="CLEANING">Cleaning (perlu dibersihkan)</option>
              <option value="AVAILABLE">Available (siap dijual)</option>
            </Select>
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Sparkles className="size-3" aria-hidden="true" />
              Default: CLEANING agar housekeeping memeriksa kamar.
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="check-out-confirm-notes">
              Catatan Check-Out (Opsional)
            </Label>
            <Textarea
              id="check-out-confirm-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Contoh: tamu meninggalkan kartu kunci di resepsionis..."
              maxLength={500}
              rows={2}
              disabled={isSubmitting}
            />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Batal
          </Button>
          <Button type="submit" disabled={isSubmitting || requiresOverride}>
            {isSubmitting ? (
              <>
                <LoaderCircle className="animate-spin" aria-hidden="true" />
                Memproses...
              </>
            ) : (
              <>
                <LogOut aria-hidden="true" />
                Proses Check-Out
              </>
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
