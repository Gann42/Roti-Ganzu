"use client";

import { useState } from "react";
import { LoaderCircle, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/api-error";
import type { GuestWithCount } from "@/types/guest";

import { deleteGuest } from "../api/guests-api";

interface DeleteGuestDialogProps {
  guest: GuestWithCount | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: (deleted: { id: string; fullName: string }) => void;
}

export function DeleteGuestDialog({
  guest,
  open,
  onOpenChange,
  onDeleted,
}: DeleteGuestDialogProps) {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reservationCount = guest?._count.reservations ?? 0;
  const protectedGuest = reservationCount > 0;

  async function handleDelete() {
    if (!guest || protectedGuest) return;

    setSubmitting(true);
    setError(null);

    try {
      const deleted = await deleteGuest(guest.id);
      toast({
        variant: "success",
        title: "Tamu dihapus",
        description: `${deleted.fullName} berhasil dihapus permanen.`,
      });
      onDeleted(deleted);
      onOpenChange(false);
    } catch (deleteError) {
      const message = getApiErrorMessage(
        deleteError,
        "Tamu gagal dihapus. Silakan coba lagi.",
      );

      setError(message);
      toast({
        variant: "error",
        title: "Tamu gagal dihapus",
        description: message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title={`Hapus tamu ${guest?.fullName ?? ""}?`}
      description="Penghapusan permanen hanya dapat dilakukan bila tamu tidak memiliki riwayat reservasi."
      size="sm"
    >
      <div className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {protectedGuest ? (
          <Alert variant="warning">
            <TriangleAlert aria-hidden="true" />
            <AlertDescription>
              Tamu ini masih memiliki{" "}
              <strong>{reservationCount} riwayat reservasi</strong>. Sistem
              menolak penghapusan agar data reservasi dan pembayaran tetap utuh.
              Tamu yang dilindungi tidak dapat dihapus paksa.
            </AlertDescription>
          </Alert>
        ) : (
          <>
            <Alert variant="success">
              <ShieldCheck aria-hidden="true" />
              <AlertDescription>
                Tamu ini tidak memiliki riwayat reservasi, sehingga aman untuk
                dihapus permanen.
              </AlertDescription>
            </Alert>
            <p className="text-sm leading-6 text-muted-foreground">
              Data tamu <strong>{guest?.fullName}</strong> akan dihapus
              permanen. Tindakan ini tidak dapat dibatalkan.
            </p>
          </>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={submitting || protectedGuest}
            title={
              protectedGuest
                ? "Tamu dengan riwayat reservasi tidak dapat dihapus"
                : undefined
            }
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 aria-hidden="true" />
            )}
            {submitting
              ? "Menghapus..."
              : protectedGuest
                ? "Tidak Dapat Dihapus"
                : "Hapus Permanen"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
