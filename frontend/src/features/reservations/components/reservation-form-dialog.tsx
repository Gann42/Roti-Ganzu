"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Calendar, LoaderCircle, User, Users } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { listGuests } from "@/features/guests/api/guests-api";
import { listRooms } from "@/features/rooms/api/rooms-api";
import { formatCurrency } from "@/lib/format";
import type { GuestWithCount } from "@/types/guest";
import type {
  CreateReservationInput,
  ReservationItem,
  UpdateReservationInput,
} from "@/types/reservation";
import type { Room } from "@/types/room";

interface ReservationFormDialogProps {
  open: boolean;
  reservation?: ReservationItem | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    input: CreateReservationInput | UpdateReservationInput,
  ) => Promise<void>;
}

function getTomorrowDateString(baseDate?: Date, addDays = 1) {
  const d = baseDate ? new Date(baseDate) : new Date();
  d.setDate(d.getDate() + addDays);
  return d.toISOString().slice(0, 10);
}

const DAY_IN_MS = 24 * 60 * 60 * 1_000;

export function ReservationFormDialog(props: ReservationFormDialogProps) {
  if (!props.open) return null;

  return (
    <ReservationFormContent
      key={props.reservation?.id ?? "new"}
      {...props}
    />
  );
}

function ReservationFormContent({
  reservation,
  onOpenChange,
  onSubmit,
}: ReservationFormDialogProps) {
  const isEditing = Boolean(reservation);

  const [guests, setGuests] = useState<GuestWithCount[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);

  // Form states initialised directly without setState in effect
  const [guestId, setGuestId] = useState(() => (reservation ? reservation.guestId : ""));
  const [roomId, setRoomId] = useState(() => (reservation ? reservation.roomId : ""));
  const [checkInDate, setCheckInDate] = useState(() =>
    reservation
      ? reservation.checkInDate.slice(0, 10)
      : getTomorrowDateString(undefined, 0),
  );
  const [checkOutDate, setCheckOutDate] = useState(() =>
    reservation
      ? reservation.checkOutDate.slice(0, 10)
      : getTomorrowDateString(undefined, 1),
  );
  const [numberOfGuests, setNumberOfGuests] = useState(() =>
    String(reservation ? reservation.numberOfGuests : 1),
  );
  const [discount, setDiscount] = useState(() =>
    reservation && Number(reservation.discount) > 0
      ? String(Number(reservation.discount))
      : "",
  );
  const [tax, setTax] = useState(() =>
    reservation && Number(reservation.tax) > 0
      ? String(Number(reservation.tax))
      : "",
  );
  const [notes, setNotes] = useState(() => reservation?.notes ?? "");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load options asynchronously
  useEffect(() => {
    let active = true;

    async function loadOptions() {
      setLoadingOptions(true);
      try {
        const [guestRes, roomRes] = await Promise.all([
          listGuests({ pageSize: 100 }),
          listRooms({ pageSize: 100 }),
        ]);

        if (!active) return;
        setGuests(guestRes.guests);
        setRooms(roomRes.rooms);
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar tamu atau kamar.",
        );
      } finally {
        if (active) {
          setLoadingOptions(false);
        }
      }
    }

    loadOptions();

    return () => {
      active = false;
    };
  }, []);

  // Selected room details
  const selectedRoom = useMemo(() => {
    return rooms.find((r) => r.id === roomId);
  }, [rooms, roomId]);

  // Calculation of estimate
  const calculation = useMemo(() => {
    if (!checkInDate || !checkOutDate) {
      return { numberOfNights: 0, roomPrice: 0, subtotal: 0, total: 0, isValid: false };
    }

    const start = new Date(`${checkInDate}T00:00:00.000Z`);
    const end = new Date(`${checkOutDate}T00:00:00.000Z`);

    if (end <= start) {
      return { numberOfNights: 0, roomPrice: 0, subtotal: 0, total: 0, isValid: false };
    }

    const nights = Math.round((end.getTime() - start.getTime()) / DAY_IN_MS);
    const roomPrice = selectedRoom
      ? Number(selectedRoom.roomType.price)
      : reservation
        ? Number(reservation.roomPrice)
        : 0;

    const subtotal = roomPrice * nights;
    const total = Math.max(0, subtotal - (Number(discount) || 0) + (Number(tax) || 0));

    return {
      numberOfNights: nights,
      roomPrice,
      subtotal,
      total,
      isValid: true,
    };
  }, [checkInDate, checkOutDate, selectedRoom, reservation, discount, tax]);

  const maxCapacity = selectedRoom
    ? selectedRoom.roomType.capacity
    : reservation
      ? reservation.room.roomType.capacity
      : 4;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isEditing && !guestId) {
      setErrorMessage("Silakan pilih tamu terlebih dahulu.");
      return;
    }

    if (!roomId) {
      setErrorMessage("Silakan pilih kamar terlebih dahulu.");
      return;
    }

    if (!calculation.isValid || calculation.numberOfNights < 1) {
      setErrorMessage("Tanggal check-out harus setelah tanggal check-in.");
      return;
    }

    const parsedGuests = Number(numberOfGuests);
    const parsedDiscount = Math.max(0, Number(discount) || 0);
    const parsedTax = Math.max(0, Number(tax) || 0);

    if (!Number.isInteger(parsedGuests) || parsedGuests < 1) {
      setErrorMessage("Jumlah tamu minimal 1 orang.");
      return;
    }

    if (parsedGuests > maxCapacity) {
      setErrorMessage(
        `Jumlah tamu (${parsedGuests}) melebihi kapasitas kamar (${maxCapacity} orang).`,
      );
      return;
    }

    try {
      setIsSubmitting(true);
      if (isEditing) {
        await onSubmit({
          roomId,
          checkInDate,
          checkOutDate,
          numberOfGuests: parsedGuests,
          discount: parsedDiscount,
          tax: parsedTax,
          notes: notes.trim() || null,
        });
      } else {
        await onSubmit({
          guestId,
          roomId,
          checkInDate,
          checkOutDate,
          numberOfGuests: parsedGuests,
          discount: parsedDiscount,
          tax: parsedTax,
          notes: notes.trim() || undefined,
        });
      }
      onOpenChange(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal menyimpan reservasi.",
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
      title={isEditing ? "Edit Reservasi" : "Tambah Reservasi Baru"}
      description={
        isEditing
          ? `Perbarui data untuk reservasi ${reservation?.reservationCode}`
          : "Masukkan data tamu, kamar, dan jadwal menginap."
      }
      size="lg"
    >
      {errorMessage && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertCircle className="size-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {loadingOptions ? (
        <div className="flex h-48 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle className="size-6 animate-spin text-primary" />
          <span>Memuat data tamu dan kamar...</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Tamu Selection */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="res-guest" className="flex items-center gap-1.5">
              <User className="size-3.5 text-muted-foreground" />
              <span>Tamu Utama {isEditing ? "(Tidak dapat diubah)" : "*"}</span>
            </Label>
            {isEditing ? (
              <Input
                id="res-guest"
                disabled
                value={`${reservation?.guest.fullName} (${reservation?.guest.phone})`}
                className="bg-muted"
              />
            ) : (
              <Select
                id="res-guest"
                value={guestId}
                onChange={(e) => setGuestId(e.target.value)}
                disabled={isSubmitting}
                required
              >
                <option value="">-- Pilih Tamu --</option>
                {guests.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.fullName} ({g.phone}){" "}
                    {g.identityNumber ? `• KTP: ${g.identityNumber}` : ""}
                  </option>
                ))}
              </Select>
            )}
          </div>

          {/* Kamar Selection */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="res-room" className="flex items-center gap-1.5">
              <span>Kamar *</span>
            </Label>
            <Select
              id="res-room"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              disabled={isSubmitting}
              required
            >
              <option value="">-- Pilih Kamar --</option>
              {rooms
                .filter(
                  (r) =>
                    r.status === "AVAILABLE" ||
                    (isEditing && r.id === reservation?.roomId),
                )
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    Kamar {r.roomNumber} — {r.roomType.name} (Kapasitas:{" "}
                    {r.roomType.capacity} orang •{" "}
                    {formatCurrency(r.roomType.price)}/malam)
                  </option>
                ))}
            </Select>
          </div>

          {/* Tanggal Check-in & Check-out */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="res-checkin" className="flex items-center gap-1.5">
                <Calendar className="size-3.5 text-muted-foreground" />
                <span>Check-In *</span>
              </Label>
              <Input
                id="res-checkin"
                type="date"
                value={checkInDate}
                onChange={(e) => setCheckInDate(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="res-checkout" className="flex items-center gap-1.5">
                <Calendar className="size-3.5 text-muted-foreground" />
                <span>Check-Out *</span>
              </Label>
              <Input
                id="res-checkout"
                type="date"
                value={checkOutDate}
                onChange={(e) => setCheckOutDate(e.target.value)}
                disabled={isSubmitting}
                required
              />
            </div>
          </div>

          {/* Jumlah Tamu */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="res-guests" className="flex items-center gap-1.5">
                <Users className="size-3.5 text-muted-foreground" />
                <span>Jumlah Tamu *</span>
              </Label>
              <span className="text-xs text-muted-foreground">
                Maksimal: {maxCapacity} orang
              </span>
            </div>
            <Input
              id="res-guests"
              type="number"
              inputMode="numeric"
              min={1}
              max={maxCapacity}
              value={numberOfGuests}
              onChange={(e) => setNumberOfGuests(e.target.value)}
              disabled={isSubmitting}
              required
            />
          </div>

          {/* Diskon dan Pajak */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="res-discount">Diskon (Rp)</Label>
              <Input
                id="res-discount"
                type="number"
                inputMode="numeric"
                min={0}
                step={1000}
                placeholder="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                disabled={isSubmitting}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="res-tax">Pajak (Rp)</Label>
              <Input
                id="res-tax"
                type="number"
                inputMode="numeric"
                min={0}
                step={1000}
                placeholder="0"
                value={tax}
                onChange={(e) => setTax(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
          </div>

          {/* Catatan Khusus */}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="res-notes">Catatan Tambahan (Opsional)</Label>
            <Textarea
              id="res-notes"
              placeholder="Permintaan khusus tamu, jam perkiraan kedatangan, dll."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={isSubmitting}
              rows={2}
            />
          </div>

          {/* Ringkasan Estimasi Biaya */}
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Durasi Menginap:</span>
              <span className="font-semibold text-foreground">
                {calculation.numberOfNights} Malam
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
              <span>Tarif Kamar:</span>
              <span>{formatCurrency(calculation.roomPrice ?? 0)} / malam</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
              <span>Subtotal:</span>
              <span>{formatCurrency(calculation.subtotal)}</span>
            </div>
            {Number(discount) > 0 && (
              <div className="mt-1 flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
                <span>Diskon:</span>
                <span>- {formatCurrency(discount)}</span>
              </div>
            )}
            {Number(tax) > 0 && (
              <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                <span>Pajak:</span>
                <span>+ {formatCurrency(tax)}</span>
              </div>
            )}
            <div className="mt-2.5 flex items-center justify-between border-t border-primary/20 pt-2 text-sm font-bold text-foreground">
              <span>Total Estimasi:</span>
              <span className="text-base text-primary">
                {formatCurrency(calculation.total)}
              </span>
            </div>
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
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>{isEditing ? "Simpan Perubahan" : "Buat Reservasi"}</span>
              )}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
