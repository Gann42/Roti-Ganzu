"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import type { Room, RoomInput, RoomTypeWithCount } from "@/types/room";

import { RoomForm } from "./room-form";

interface RoomFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "edit";
  room?: Room | null;
  roomTypes: RoomTypeWithCount[];
  loadingRoomTypes?: boolean;
  roomTypesError?: string | null;
  submitting: boolean;
  error?: string | null;
  onSubmit: (input: RoomInput) => Promise<void>;
}

export function RoomFormDialog(props: RoomFormDialogProps) {
  if (!props.open || (props.mode === "edit" && !props.room)) {
    return null;
  }

  return (
    <RoomFormDialogContent
      key={props.mode === "edit" ? props.room?.id : "new"}
      {...props}
    />
  );
}

function RoomFormDialogContent({
  onOpenChange,
  mode,
  room,
  roomTypes,
  loadingRoomTypes,
  roomTypesError,
  submitting,
  error,
  onSubmit,
}: RoomFormDialogProps) {
  // Kamar baru hanya boleh memakai tipe aktif. Saat edit, tipe lama tetap
  // ditampilkan meskipun sudah nonaktif agar data historis tidak hilang.
  const availableRoomTypes =
    mode === "create"
      ? roomTypes.filter((roomType) => roomType.isActive)
      : roomTypes;

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title={mode === "create" ? "Tambah kamar baru" : `Edit kamar ${room?.roomNumber ?? ""}`}
      description={
        mode === "create"
          ? "Nomor kamar harus unik. Harga, kapasitas, luas, dan fasilitas mengikuti tipe kamar yang dipilih."
          : "Perbarui nomor, tipe, lantai, atau deskripsi kamar. Status kamar diubah melalui aksi Ubah Status."
      }
      size="lg"
    >
      {loadingRoomTypes ? (
        <div className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : roomTypesError ? (
        <Alert variant="destructive">
          <AlertTitle>Tipe kamar gagal dimuat</AlertTitle>
          <AlertDescription>{roomTypesError}</AlertDescription>
        </Alert>
      ) : availableRoomTypes.length === 0 ? (
        <Alert variant="warning">
          <AlertTitle>Belum ada tipe kamar aktif</AlertTitle>
          <AlertDescription>
            Tambahkan atau aktifkan tipe kamar terlebih dahulu sebelum membuat
            kamar baru.
          </AlertDescription>
        </Alert>
      ) : (
        <RoomForm
          mode={mode}
          embedded
          roomTypes={availableRoomTypes}
          initialRoom={room ?? undefined}
          submitting={submitting}
          error={error}
          onSubmit={onSubmit}
          onCancel={() => onOpenChange(false)}
        />
      )}
    </Dialog>
  );
}
