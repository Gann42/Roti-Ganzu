"use client";

import { useEffect, useState } from "react";
import { AlertCircle, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { listReservations } from "@/features/reservations/api/reservations-api";
import { formatCurrency } from "@/lib/format";
import type {
  CreatePaymentInput,
  PaymentMethod,
  PaymentType,
} from "@/types/payment";
import type { ReservationItem } from "@/types/reservation";

interface PaymentFormDialogProps {
  open: boolean;
  reservationId?: string;
  defaultAmount?: number;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: CreatePaymentInput) => Promise<void>;
}

export function PaymentFormDialog(props: PaymentFormDialogProps) {
  if (!props.open) return null;

  return (
    <PaymentFormContent
      key={props.reservationId ?? "general-payment"}
      {...props}
    />
  );
}

function PaymentFormContent({
  reservationId: initialResId,
  defaultAmount,
  onOpenChange,
  onSubmit,
}: PaymentFormDialogProps) {
  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [loadingReservations, setLoadingReservations] = useState(() => !initialResId);

  const [reservationId, setReservationId] = useState(initialResId ?? "");
  const [amount, setAmount] = useState<string>(() =>
    defaultAmount && defaultAmount > 0 ? String(defaultAmount) : "",
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [paymentType, setPaymentType] = useState<PaymentType>("DEPOSIT");
  const [notes, setNotes] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Jika reservationId belum ada, load reservasi aktif yang belum lunas
  useEffect(() => {
    if (initialResId) return;

    let active = true;

    listReservations({ pageSize: 50 })
      .then((res) => {
        if (!active) return;
        // Tampilkan reservasi yang belum lunas dan tidak dibatalkan
        const unpaid = res.reservations.filter(
          (r) => Number(r.remainingAmount) > 0 && r.status !== "CANCELLED",
        );
        setReservations(unpaid);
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

  const selectedReservation = reservations.find((r) => r.id === reservationId);

  // Jika reservasi dipilih dan amount masih 0, defaultkan ke sisa tagihan
  const handleReservationSelect = (id: string) => {
    setReservationId(id);
    const chosen = reservations.find((r) => r.id === id);
    if (chosen) {
      const rem = Number(chosen.remainingAmount);
      if (rem > 0) {
        setAmount(String(rem));
        setPaymentType("SETTLEMENT");
      }
    }
  };

  const handleFillFull = () => {
    if (selectedReservation) {
      setAmount(String(Number(selectedReservation.remainingAmount)));
      setPaymentType("SETTLEMENT");
    } else if (defaultAmount) {
      setAmount(String(defaultAmount));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!reservationId) {
      setErrorMessage("Silakan pilih reservasi terlebih dahulu.");
      return;
    }

    const parsedAmount = Number(amount);

    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMessage("Nominal pembayaran harus lebih dari 0.");
      return;
    }

    try {
      setIsSubmitting(true);
      await onSubmit({
        reservationId,
        amount: parsedAmount,
        paymentMethod,
        paymentType,
        paymentStatus: "SUCCESS",
        notes: notes.trim() || undefined,
      });
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal mencatat pembayaran.",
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
      title="Catat Pembayaran"
      description="Masukkan data transaksi pembayaran tamu."
      size="md"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {errorMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Pilih Reservasi */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pay-res">Pilih Reservasi *</Label>
          {initialResId ? (
            <Input
              id="pay-res"
              value={`Reservasi Terpilih (Sisa: ${formatCurrency(defaultAmount ?? 0)})`}
              disabled
              className="bg-muted text-xs"
            />
          ) : loadingReservations ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <LoaderCircle className="size-3.5 animate-spin" />
              <span>Memuat data reservasi...</span>
            </div>
          ) : (
            <Select
              id="pay-res"
              value={reservationId}
              onChange={(e) => handleReservationSelect(e.target.value)}
              disabled={isSubmitting}
              required
            >
              <option value="">-- Pilih Reservasi --</option>
              {reservations.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.reservationCode} — {r.guest.fullName} (Kamar{" "}
                  {r.room.roomNumber}) • Sisa: {formatCurrency(r.remainingAmount)}
                </option>
              ))}
            </Select>
          )}
        </div>

        {/* Nominal & Tombol Lunasi */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="pay-amount">Nominal Pembayaran (Rp) *</Label>
            {(selectedReservation || defaultAmount) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleFillFull}
                className="h-6 px-2 text-[11px] text-primary hover:underline"
              >
                Lunasi Sisa Tagihan
              </Button>
            )}
          </div>
          <Input
            id="pay-amount"
            type="number"
            inputMode="numeric"
            min={1}
            step={1000}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Contoh: 350000"
            disabled={isSubmitting}
            required
          />
        </div>

        {/* Jenis & Metode */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pay-type">Jenis Pembayaran *</Label>
            <Select
              id="pay-type"
              value={paymentType}
              onChange={(e) => setPaymentType(e.target.value as PaymentType)}
              disabled={isSubmitting}
              required
            >
              <option value="DEPOSIT">Uang Muka (Deposit)</option>
              <option value="SETTLEMENT">Pelunasan (Settlement)</option>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pay-method">Metode Pembayaran *</Label>
            <Select
              id="pay-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              disabled={isSubmitting}
              required
            >
              <option value="CASH">Tunai (Cash)</option>
              <option value="TRANSFER">Transfer Bank</option>
              <option value="QRIS">QRIS</option>
            </Select>
          </div>
        </div>

        {/* Catatan / Referensi */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="pay-notes">Catatan / Nomor Referensi (Opsional)</Label>
          <Textarea
            id="pay-notes"
            placeholder="Contoh: No. ref transfer BCA 123456789 atau bukti QRIS"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isSubmitting}
            rows={2}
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
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <LoaderCircle className="mr-2 size-4 animate-spin" />
                <span>Memproses...</span>
              </>
            ) : (
              <span>Simpan Pembayaran</span>
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

