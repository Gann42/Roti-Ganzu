"use client";

import { useState } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { getApiErrorMessage } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { Room, RoomStatus } from "@/types/room";

import { updateRoomStatus } from "../api/rooms-api";
import { ROOM_STATUS_VALUES, roomStatusOptions } from "../room-status";

interface ChangeStatusDialogProps {
  room: Room | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}

export function ChangeStatusDialog(props: ChangeStatusDialogProps) {
  if (!props.open || !props.room) {
    return null;
  }

  return (
    <ChangeStatusDialogContent key={props.room.id} {...props} room={props.room} />
  );
}

function ChangeStatusDialogContent({
  room,
  onOpenChange,
  onUpdated,
}: ChangeStatusDialogProps & { room: Room }) {
  const [selected, setSelected] = useState<RoomStatus>(room.status);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    if (!room) return;

    setSubmitting(true);
    setError(null);

    try {
      await updateRoomStatus(room.id, selected);
      onUpdated();
      onOpenChange(false);
    } catch (updateError) {
      setError(
        getApiErrorMessage(
          updateError,
          "Status kamar gagal diperbarui. Silakan coba lagi.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) {
          onOpenChange(nextOpen);
        }
      }}
      title={`Ubah status kamar ${room?.roomNumber ?? ""}`}
      description="Status ini adalah status fisik kamar, bukan ketersediaan berdasarkan tanggal reservasi."
    >
      <div className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="grid gap-2 sm:grid-cols-2">
          {ROOM_STATUS_VALUES.map((status) => {
            const option = roomStatusOptions[status];
            const active = selected === status;

            return (
              <button
                key={status}
                type="button"
                onClick={() => setSelected(status)}
                disabled={submitting}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors",
                  active
                    ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                    : "hover:bg-muted/60",
                )}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span
                    className={cn("size-2 rounded-full", option.dotClassName)}
                  />
                  {option.label}
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                  {option.description}
                </span>
              </button>
            );
          })}
        </div>

        {room?.status === "OCCUPIED" ? (
          <Alert variant="warning">
            <AlertDescription>
              Kamar sedang terisi. Jika masih ada reservasi berstatus check-in,
              backend akan menolak perubahan status selain Terisi. Lakukan
              check-out terlebih dahulu.
            </AlertDescription>
          </Alert>
        ) : null}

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
            onClick={handleSave}
            disabled={submitting || selected === room?.status}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw aria-hidden="true" />
            )}
            {submitting ? "Menyimpan..." : "Simpan Status"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
