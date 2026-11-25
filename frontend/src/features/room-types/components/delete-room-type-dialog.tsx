"use client";

import { useState } from "react";
import { LoaderCircle, Trash2, TriangleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/api-error";
import type { RoomTypeWithCount } from "@/types/room";

import { deleteRoomType } from "../api/room-types-api";

interface DeleteRoomTypeDialogProps {
  roomType: RoomTypeWithCount | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: (deleted: { id: string; name: string }) => void;
}

export function DeleteRoomTypeDialog({
  roomType,
  open,
  onOpenChange,
  onDeleted,
}: DeleteRoomTypeDialogProps) {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const roomCount = roomType?._count.rooms ?? 0;

  async function handleDelete() {
    if (!roomType) return;

    setSubmitting(true);
    setError(null);

    try {
      const deleted = await deleteRoomType(roomType.id);
      toast({
        variant: "success",
        title: "Tipe kamar dihapus",
        description: `${deleted.name} berhasil dihapus permanen.`,
      });
      onDeleted(deleted);
      onOpenChange(false);
    } catch (deleteError) {
      const message = getApiErrorMessage(
        deleteError,
        "Tipe kamar gagal dihapus. Silakan coba lagi.",
      );

      setError(message);
      toast({
        variant: "error",
        title: "Tipe kamar gagal dihapus",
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
      title={`Hapus tipe ${roomType?.name ?? ""}?`}
      description="Penghapusan permanen hanya dapat dilakukan bila tipe kamar tidak sedang digunakan oleh kamar mana pun."
      size="sm"
    >
      <div className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {roomCount > 0 ? (
          <Alert variant="warning">
            <TriangleAlert aria-hidden="true" />
            <AlertDescription>
              Tipe ini masih digunakan oleh <strong>{roomCount} kamar</strong>.
              Sistem akan menolak penghapusan sampai kamar tersebut dipindahkan
              ke tipe lain atau dihapus terlebih dahulu.
            </AlertDescription>
          </Alert>
        ) : (
          <p className="text-sm leading-6 text-muted-foreground">
            Data tipe <strong>{roomType?.name}</strong> akan dihapus permanen.
            Tindakan ini tidak dapat dibatalkan.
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
            disabled={submitting}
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
