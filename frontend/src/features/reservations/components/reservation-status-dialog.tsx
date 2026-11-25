"use client";

import { useState } from "react";
import { AlertCircle, AlertTriangle, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type {
  ReservationItem,
  ReservationStatus,
  UpdateReservationStatusInput,
} from "@/types/reservation";
import { ReservationStatusBadge } from "./reservation-status-badge";

interface ReservationStatusDialogProps {
  open: boolean;
  reservation: ReservationItem | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (id: string, input: UpdateReservationStatusInput) => Promise<void>;
}

export function ReservationStatusDialog(props: ReservationStatusDialogProps) {
  if (!props.open || !props.reservation) return null;

  return (
    <ReservationStatusContent
      key={`${props.reservation.id}-${props.reservation.status}`}
      {...props}
      reservation={props.reservation}
    />
  );
}

function ReservationStatusContent({
  reservation,
  onOpenChange,
  onSubmit,
}: ReservationStatusDialogProps & { reservation: ReservationItem }) {
  const [selectedStatus, setSelectedStatus] = useState<ReservationStatus>(() => {
    if (reservation.status === "PENDING") return "CONFIRMED";
    if (reservation.status === "CONFIRMED") return "CANCELLED";
    return reservation.status;
  });
  const [reasonNotes, setReasonNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Next possible allowed statuses
  const allowedTransitions: { status: ReservationStatus; label: string }[] = [];

  if (reservation.status === "PENDING") {
    allowedTransitions.push(
      { status: "CONFIRMED", label: "Konfirmasi Reservasi (CONFIRMED)" },
      { status: "CANCELLED", label: "Batalkan Reservasi (CANCELLED)" },
    );
  } else if (reservation.status === "CONFIRMED") {
    allowedTransitions.push(
      { status: "CANCELLED", label: "Batalkan Reservasi (CANCELLED)" },
      { status: "CHECKED_IN", label: "Proses Check-In (CHECKED_IN)" },
      { status: "PENDING", label: "Kembalikan ke Menunggu (PENDING)" },
    );
  } else if (reservation.status === "CHECKED_IN") {
    allowedTransitions.push(
      { status: "CHECKED_OUT", label: "Proses Check-Out (CHECKED_OUT)" },
      { status: "CONFIRMED", label: "Koreksi ke Terkonfirmasi (CONFIRMED)" },
    );
  }

  const isCancelling = selectedStatus === "CANCELLED";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (isCancelling && !reasonNotes.trim()) {
      setErrorMessage("Silakan isi alasan pembatalan reservasi.");
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit(reservation.id, {
        status: selectedStatus,
        notes: reasonNotes.trim() || undefined,
      });
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Gagal memperbarui status reservasi.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={true}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) onOpenChange(nextOpen);
      }}
      title="Ubah Status Reservasi"
      description={`Reservasi ${reservation.reservationCode} (${reservation.guest.fullName})`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {errorMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex items-center justify-between rounded-lg border bg-muted/40 p-3 text-xs">
          <span className="text-muted-foreground">Status Saat Ini:</span>
          <ReservationStatusBadge status={reservation.status} />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="status-select">Pilih Status Baru *</Label>
          <Select
            id="status-select"
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as ReservationStatus)}
            disabled={isSubmitting || allowedTransitions.length === 0}
          >
            {allowedTransitions.map((t) => (
              <option key={t.status} value={t.status}>
                {t.label}
              </option>
            ))}
          </Select>
        </div>

        {isCancelling && (
          <div className="flex flex-col gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="size-4" />
              <span>Peringatan Pembatalan</span>
            </div>
            <p>
              Membatalkan reservasi akan membebaskan kamar pada rentang tanggal
              tersebut agar dapat dipesan kembali oleh tamu lain. Tindakan ini
              tidak dapat dibatalkan.
            </p>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="status-notes">
            {isCancelling ? "Alasan Pembatalan *" : "Catatan Perubahan (Opsional)"}
          </Label>
          <Textarea
            id="status-notes"
            placeholder={
              isCancelling
                ? "Tuliskan alasan tamu membatalkan pesanan..."
                : "Catatan terkait perubahan status ini..."
            }
            value={reasonNotes}
            onChange={(e) => setReasonNotes(e.target.value)}
            disabled={isSubmitting}
            required={isCancelling}
            rows={3}
          />
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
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
            variant={isCancelling ? "destructive" : "default"}
            disabled={isSubmitting || allowedTransitions.length === 0}
          >
            {isSubmitting ? (
              <>
                <LoaderCircle className="mr-2 size-4 animate-spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <span>
                {isCancelling ? "Batalkan Reservasi" : "Simpan Status"}
              </span>
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
