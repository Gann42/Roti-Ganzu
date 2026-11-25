"use client";

import { useState } from "react";
import { AlertCircle, LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { ReservationItem } from "@/types/reservation";

interface DeleteReservationDialogProps {
  open: boolean;
  reservation: ReservationItem | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (id: string) => Promise<void>;
}

export function DeleteReservationDialog({
  open,
  reservation,
  onOpenChange,
  onConfirm,
}: DeleteReservationDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!reservation) return null;

  const handleDelete = async () => {
    setErrorMessage(null);
    try {
      setIsDeleting(true);
      await onConfirm(reservation.id);
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal menghapus reservasi.",
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isDeleting) onOpenChange(nextOpen);
      }}
      title={`Hapus Reservasi ${reservation.reservationCode}?`}
      description={`Tamu: ${reservation.guest.fullName}`}
      size="sm"
    >
      <div className="space-y-4">
        {errorMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="size-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-xs text-muted-foreground">
          <p>
            Penghapusan permanen hanya diizinkan untuk reservasi berstatus{" "}
            <strong>PENDING</strong> yang belum memiliki transaksi pembayaran.
            Tindakan ini tidak dapat dibatalkan.
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isDeleting}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isDeleting}
          >
            {isDeleting ? (
              <>
                <LoaderCircle className="mr-2 size-4 animate-spin" />
                <span>Menghapus...</span>
              </>
            ) : (
              <span>Hapus Permanen</span>
            )}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
