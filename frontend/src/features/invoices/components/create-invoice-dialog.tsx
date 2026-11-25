"use client";

import { useEffect, useState } from "react";
import { AlertCircle, FileText, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { listReservations } from "@/features/reservations/api/reservations-api";
import { formatCurrency, formatDate } from "@/lib/format";
import type { CreateInvoiceInput } from "@/types/invoice";
import type { ReservationItem } from "@/types/reservation";

interface CreateInvoiceDialogProps {
  open: boolean;
  reservationId?: string;
  reservationCode?: string;
  guestName?: string;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: CreateInvoiceInput) => Promise<void>;
}

export function CreateInvoiceDialog(props: CreateInvoiceDialogProps) {
  if (!props.open) return null;

  return (
    <CreateInvoiceContent
      key={props.reservationId ?? "general-create-invoice"}
      {...props}
    />
  );
}

function CreateInvoiceContent({
  reservationId: initialResId,
  reservationCode: initialResCode,
  guestName: initialGuestName,
  onOpenChange,
  onSubmit,
}: CreateInvoiceDialogProps) {
  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [loadingReservations, setLoadingReservations] = useState(() => !initialResId);
  const [reservationId, setReservationId] = useState(initialResId ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Jika reservationId belum disediakan, ambil daftar reservasi aktif
  useEffect(() => {
    if (initialResId) return;

    let active = true;

    listReservations({ pageSize: 50 })
      .then((res) => {
        if (!active) return;
        // Hanya reservasi yang bukan CANCELLED
        const validReservations = res.reservations.filter(
          (r) => r.status !== "CANCELLED",
        );
        setReservations(validReservations);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar reservasi.",
        );
      })
      .finally(() => {
        if (active) setLoadingReservations(false);
      });

    return () => {
      active = false;
    };
  }, [initialResId]);

  const selectedReservation = initialResId
    ? null
    : reservations.find((r) => r.id === reservationId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const targetResId = initialResId || reservationId;
    if (!targetResId) {
      setErrorMessage("Silakan pilih reservasi terlebih dahulu.");
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit({ reservationId: targetResId });
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menerbitkan invoice.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title="Terbitkan Invoice Reservasi"
      description="Buat dokumen invoice resmi untuk tagihan reservasi dan catatan pembayaran."
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-2">
        {errorMessage && (
          <div className="flex items-start gap-2.5 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {initialResId ? (
          <div className="rounded-lg border bg-muted/40 p-3.5 space-y-1">
            <span className="text-xs text-muted-foreground">Reservasi Terpilih:</span>
            <div className="font-semibold text-sm text-foreground">
              {initialResCode || initialResId}
            </div>
            {initialGuestName && (
              <p className="text-xs text-muted-foreground">Tamu: {initialGuestName}</p>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="reservation-select">
              Pilih Reservasi <span className="text-destructive">*</span>
            </Label>
            {loadingReservations ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                <LoaderCircle className="size-4 animate-spin" />
                Memuat daftar reservasi...
              </div>
            ) : (
              <Select
                id="reservation-select"
                value={reservationId}
                onChange={(e) => setReservationId(e.target.value)}
                required
              >
                <option value="">-- Pilih Kode Reservasi / Tamu --</option>
                {reservations.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.reservationCode} - {r.guest.fullName} (Kamar {r.room.roomNumber})
                  </option>
                ))}
              </Select>
            )}
          </div>
        )}

        {selectedReservation && (
          <div className="rounded-lg border bg-muted/30 p-3 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Periode Menginap:</span>
              <span className="font-medium">
                {formatDate(selectedReservation.checkInDate)} –{" "}
                {formatDate(selectedReservation.checkOutDate)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Tagihan:</span>
              <span className="font-semibold text-foreground">
                {formatCurrency(Number(selectedReservation.totalAmount))}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sudah Dibayar:</span>
              <span className="text-emerald-600 font-medium">
                {formatCurrency(Number(selectedReservation.paidAmount))}
              </span>
            </div>
            <div className="flex justify-between border-t pt-1.5">
              <span className="text-muted-foreground">Sisa Tagihan:</span>
              <span className="font-semibold text-amber-600">
                {formatCurrency(Number(selectedReservation.remainingAmount))}
              </span>
            </div>
          </div>
        )}

        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-muted-foreground leading-relaxed">
          <p>
            Nomor invoice akan digenerate otomatis dengan format unik{" "}
            <code className="font-mono font-semibold text-foreground">INV-YYYYMMDD-XXXXXX</code>.
            Invoice mencakup subtotal, diskon, pajak, biaya tambahan, serta seluruh riwayat pembayaran.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t">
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
            disabled={isSubmitting || (!initialResId && !reservationId)}
            className="gap-2"
          >
            {isSubmitting ? (
              <>
                <LoaderCircle className="size-4 animate-spin" />
                Menerbitkan...
              </>
            ) : (
              <>
                <FileText className="size-4" />
                Terbitkan Invoice
              </>
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

