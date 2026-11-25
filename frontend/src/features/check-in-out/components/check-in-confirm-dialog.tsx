"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CircleCheck,
  LoaderCircle,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/features/auth";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateOnly } from "@/lib/format";
import type {
  CheckInDetailResult,
  CheckInOutReservation,
} from "@/types/check-in-out";

import { getCheckInDetail, processCheckIn } from "../api/check-in-out-api";
import { PaymentSettlementBadge } from "./payment-settlement-badge";

interface CheckInConfirmDialogProps {
  open: boolean;
  reservation: CheckInOutReservation | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: (reservation: CheckInOutReservation) => void;
}

export function CheckInConfirmDialog({
  open,
  reservation,
  onOpenChange,
  onSuccess,
}: CheckInConfirmDialogProps) {
  if (!open || !reservation) return null;

  return (
    <CheckInConfirmContent
      key={reservation.id}
      reservation={reservation}
      onOpenChange={onOpenChange}
      onSuccess={onSuccess}
    />
  );
}

function CheckInConfirmContent({
  reservation,
  onOpenChange,
  onSuccess,
}: Omit<CheckInConfirmDialogProps, "open"> & {
  reservation: CheckInOutReservation;
}) {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const [detail, setDetail] = useState<CheckInDetailResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [overrideEarlyCheckIn, setOverrideEarlyCheckIn] = useState(false);
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setIsLoading(true);
      setLoadError(null);

      try {
        const result = await getCheckInDetail(reservation.id);
        if (active) setDetail(result);
      } catch (error) {
        if (!active) return;
        setLoadError(
          getApiErrorMessage(
            error,
            "Gagal memuat kelayakan check-in reservasi.",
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

    const { eligibility } = detail;

    if (eligibility.blockers.length > 0) {
      setSubmitError(
        "Reservasi masih memiliki penghalang check-in. Selesaikan semua syarat terlebih dahulu.",
      );
      return;
    }

    if (eligibility.isEarlyCheckIn) {
      if (!overrideEarlyCheckIn) {
        setSubmitError(
          "Aktifkan persetujuan early check-in sebelum memproses.",
        );
        return;
      }

      if (!isAdmin) {
        setSubmitError(
          "Hanya Admin yang berhak menyetujui early check-in.",
        );
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const updated = await processCheckIn(reservation.id, {
        overrideEarlyCheckIn: eligibility.isEarlyCheckIn
          ? overrideEarlyCheckIn
          : false,
        notes: notes.trim() || undefined,
      });
      onSuccess(updated);
      onOpenChange(false);
    } catch (error) {
      setSubmitError(
        getApiErrorMessage(error, "Gagal memproses check-in reservasi."),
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
        title="Konfirmasi Check-In"
        description={`Memeriksa kelayakan reservasi ${reservation.reservationCode}.`}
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
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
      </Dialog>
    );
  }

  if (loadError || !detail) {
    return (
      <Dialog
        open={true}
        onOpenChange={onOpenChange}
        title="Konfirmasi Check-In"
        description="Kelayakan check-in tidak dapat diperiksa."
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
          <AlertTitle>Gagal memuat data</AlertTitle>
          <AlertDescription>
            {loadError ?? "Reservasi tidak ditemukan."}
          </AlertDescription>
        </Alert>
      </Dialog>
    );
  }

  const { eligibility, summary } = detail;
  const hasBlockers = eligibility.blockers.length > 0;
  const requiresApproval =
    eligibility.isEarlyCheckIn && (!isAdmin || !overrideEarlyCheckIn);

  return (
    <Dialog
      open={true}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) onOpenChange(nextOpen);
      }}
      title="Konfirmasi Check-In"
      description={`${reservation.reservationCode} · ${reservation.guest.fullName}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {submitError ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>Check-in belum dapat diproses</AlertTitle>
            <AlertDescription>{submitError}</AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 p-3">
          <PaymentSettlementBadge remainingAmount={summary.remainingAmount} />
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
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Users className="size-3.5" aria-hidden="true" />
              {reservation.numberOfGuests} tamu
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
              Lantai {reservation.room.floor} · Status{" "}
              {reservation.room.status}
            </p>
          </div>
        </div>

        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-xl border p-3">
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              Rencana Check-In
            </p>
            <p className="mt-1 font-semibold text-foreground">
              {formatDateOnly(reservation.checkInDate)}
            </p>
          </div>
          <div className="rounded-xl border p-3">
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              Rencana Check-Out
            </p>
            <p className="mt-1 font-semibold text-foreground">
              {formatDateOnly(reservation.checkOutDate)}
            </p>
            <p className="text-muted-foreground">
              {reservation.numberOfNights} malam
            </p>
          </div>
        </div>

        {hasBlockers ? (
          <Alert variant="destructive">
            <AlertCircle aria-hidden="true" />
            <AlertTitle>Reservasi belum memenuhi syarat check-in</AlertTitle>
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
              Kamar dan status reservasi lolos pemeriksaan. Proses check-in
              akan mengubah status kamar menjadi OCCUPIED.
            </AlertDescription>
          </Alert>
        )}

        {eligibility.isEarlyCheckIn ? (
          <Alert variant="warning">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle>Check-in lebih awal</AlertTitle>
            <AlertDescription>
              Tanggal check-in reservasi belum tiba. Persetujuan Admin
              diperlukan sebelum tamu dapat menempati kamar.
            </AlertDescription>
          </Alert>
        ) : null}

        {eligibility.isEarlyCheckIn ? (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
            <input
              type="checkbox"
              checked={overrideEarlyCheckIn}
              onChange={(event) =>
                setOverrideEarlyCheckIn(event.target.checked)
              }
              disabled={!isAdmin || isSubmitting}
              className="mt-0.5 size-4 shrink-0 accent-primary disabled:cursor-not-allowed"
            />
            <span>
              <span className="flex items-center gap-1.5 font-semibold text-foreground">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                Setujui early check-in
              </span>
              <span className="mt-0.5 block text-muted-foreground">
                {isAdmin
                  ? "Aktifkan untuk memproses check-in sebelum tanggal yang dijadwalkan. Tindakan ini tercatat di activity log."
                  : "Hanya Admin yang dapat menyetujui early check-in. Hubungi Admin untuk melanjutkan."}
              </span>
            </span>
          </label>
        ) : null}

        <div className="rounded-xl border p-3 text-xs">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Ringkasan Tagihan
          </p>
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
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="check-in-confirm-notes">
            Catatan Check-In (Opsional)
          </Label>
          <Textarea
            id="check-in-confirm-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Contoh: tamu tiba bersama keluarga, permintaan kamar non-smoking..."
            maxLength={500}
            rows={2}
            disabled={isSubmitting}
          />
          <span className="text-right text-[11px] text-muted-foreground">
            {notes.length}/500
          </span>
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
          <Button
            type="submit"
            disabled={isSubmitting || hasBlockers || requiresApproval}
          >
            {isSubmitting ? (
              <>
                <LoaderCircle className="animate-spin" aria-hidden="true" />
                Memproses...
              </>
            ) : (
              <>
                <LogIn aria-hidden="true" />
                Proses Check-In
              </>
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
