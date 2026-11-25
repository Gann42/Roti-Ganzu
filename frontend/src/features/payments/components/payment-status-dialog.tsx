"use client";

import { useState } from "react";
import { AlertCircle, AlertTriangle, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/format";
import type { PaymentItem, UpdatePaymentStatusInput } from "@/types/payment";

interface PaymentStatusDialogProps {
  open: boolean;
  payment: PaymentItem | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (id: string, input: UpdatePaymentStatusInput) => Promise<void>;
}

export function PaymentStatusDialog(props: PaymentStatusDialogProps) {
  if (!props.open || !props.payment) return null;

  return (
    <PaymentStatusContent
      key={`${props.payment.id}-${props.payment.paymentStatus}`}
      {...props}
      payment={props.payment}
    />
  );
}

function PaymentStatusContent({
  payment,
  onOpenChange,
  onSubmit,
}: PaymentStatusDialogProps & { payment: PaymentItem }) {
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!reason.trim()) {
      setErrorMessage("Silakan isi alasan pembatalan (void) pembayaran.");
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit(payment.id, {
        paymentStatus: "FAILED",
        notes: reason.trim(),
      });
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal membatalkan pembayaran.",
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
      title="Batalkan (Void) Pembayaran"
      description={`Kode: ${payment.paymentCode} • ${payment.reservation.reservationCode}`}
      size="md"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {errorMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="flex flex-col gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="size-4" />
            <span>Peringatan Pembatalan Transaksi</span>
          </div>
          <p>
            Membatalkan pembayaran sebesar{" "}
            <strong>{formatCurrency(payment.amount)}</strong> akan otomatis
            mengurangi total terbayar dan mengembalikan sisa tagihan pada
            reservasi <strong>{payment.reservation.reservationCode}</strong>.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="void-reason">Alasan Pembatalan (Wajib) *</Label>
          <Textarea
            id="void-reason"
            placeholder="Contoh: Salah memasukkan nominal kasir / transaksi dibatalkan oleh tamu."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={isSubmitting}
            required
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
          <Button type="submit" variant="destructive" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <LoaderCircle className="mr-2 size-4 animate-spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <span>Void Pembayaran</span>
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

