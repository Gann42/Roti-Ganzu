"use client";

import { useState } from "react";
import { LoaderCircle, Trash2, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { getApiErrorMessage } from "@/lib/api-error";
import type { Room } from "@/types/room";

import { deleteRoom } from "../api/rooms-api";

interface DeleteRoomDialogProps {
  room: Room | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
}

export function DeleteRoomDialog({
  room,
  open,
  onOpenChange,
  onDeleted,
}: DeleteRoomDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasReservations = (room?._count.reservations ?? 0) > 0;

  async function handleDelete() {
    if (!room) return;

    setSubmitting(true);
    setError(null);

    try {
      await deleteRoom(room.id);
      onDeleted();
      onOpenChange(false);
    } catch (deleteError) {
      setError(
        getApiErrorMessage(
          deleteError,
          "Kamar gagal dihapus. Silakan coba lagi.",
        ),
      );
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
      title={`Hapus kamar ${room?.roomNumber ?? ""}?`}
      description="Penghapusan permanen hanya dapat dilakukan bila kamar belum memiliki riwayat reservasi."
      size="sm"
    >
      <div className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {hasReservations ? (
          <Alert variant="warning">
            <TriangleAlert aria-hidden="true" />
            <AlertDescription>
              Kamar ini memiliki {room?._count.reservations} riwayat reservasi
              dan tidak dapat dihapus permanen. Gunakan status{" "}
              <strong>Perawatan</strong> untuk menonaktifkannya tanpa menghapus
              data.
            </AlertDescription>
          </Alert>
        ) : (
          <p className="text-sm leading-6 text-muted-foreground">
            Data kamar <strong>{room?.roomNumber}</strong> akan dihapus
            permanen. Tindakan ini tidak dapat dibatalkan.
          </p>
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
            disabled={submitting || hasReservations}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 aria-hidden="true" />
            )}
            {submitting ? "Menghapus..." : "Hapus Permanen"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
