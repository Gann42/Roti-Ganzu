"use client";

import { useState } from "react";
import { LoaderCircle, Save } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/format";
import type { Room, RoomInput, RoomStatus, RoomTypeWithCount } from "@/types/room";

import { ROOM_STATUS_VALUES, roomStatusOptions } from "../room-status";

interface RoomFormProps {
  mode: "create" | "edit";
  roomTypes: RoomTypeWithCount[];
  initialRoom?: Room;
  submitting: boolean;
  error?: string | null;
  /** Dipakai saat form dirender di dalam dialog agar tidak membungkus Card. */
  embedded?: boolean;
  onSubmit: (input: RoomInput) => Promise<void>;
  onCancel: () => void;
}

interface RoomFormValues {
  roomNumber: string;
  roomTypeId: string;
  floor: string;
  status: RoomStatus;
  description: string;
}

export function RoomForm({
  mode,
  roomTypes,
  initialRoom,
  submitting,
  error,
  embedded = false,
  onSubmit,
  onCancel,
}: RoomFormProps) {
  const [values, setValues] = useState<RoomFormValues>(() => ({
    roomNumber: initialRoom?.roomNumber ?? "",
    roomTypeId: initialRoom?.roomTypeId ?? "",
    floor: initialRoom ? String(initialRoom.floor) : "",
    status: initialRoom?.status ?? "AVAILABLE",
    description: initialRoom?.description ?? "",
  }));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const selectedType = roomTypes.find(
    (roomType) => roomType.id === values.roomTypeId,
  );

  function updateValue<K extends keyof RoomFormValues>(
    key: K,
    value: RoomFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    const roomNumber = values.roomNumber.trim().toUpperCase();

    if (!roomNumber) {
      nextErrors.roomNumber = "Nomor kamar wajib diisi.";
    } else if (!/^[A-Z0-9-]+$/.test(roomNumber)) {
      nextErrors.roomNumber =
        "Nomor kamar hanya boleh berisi huruf, angka, dan tanda hubung.";
    } else if (roomNumber.length > 20) {
      nextErrors.roomNumber = "Nomor kamar maksimal 20 karakter.";
    }

    if (!values.roomTypeId) {
      nextErrors.roomTypeId = "Tipe kamar wajib dipilih.";
    }

    const floorNumber = Number(values.floor);

    if (
      !values.floor.trim() ||
      !Number.isInteger(floorNumber) ||
      floorNumber < 1 ||
      floorNumber > 100
    ) {
      nextErrors.floor = "Lantai harus bilangan bulat antara 1 dan 100.";
    }

    if (values.description.trim().length > 2_000) {
      nextErrors.description = "Deskripsi maksimal 2.000 karakter.";
    }

    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    await onSubmit({
      roomNumber,
      roomTypeId: values.roomTypeId,
      floor: floorNumber,
      description: values.description.trim() || null,
      ...(mode === "create" ? { status: values.status } : {}),
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Perubahan gagal disimpan</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card
        className={
          embedded
            ? "gap-4 border-0 bg-transparent py-0 shadow-none"
            : undefined
        }
      >
        {embedded ? null : (
          <CardHeader>
            <CardTitle>Informasi Kamar</CardTitle>
            <CardDescription>
              Kapasitas, harga, luas, dan fasilitas mengikuti tipe kamar yang
              dipilih.
            </CardDescription>
          </CardHeader>
        )}
        <CardContent className={embedded ? "px-0" : undefined}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="roomNumber">
                Nomor kamar <span className="text-destructive">*</span>
              </Label>
              <Input
                id="roomNumber"
                value={values.roomNumber}
                onChange={(event) =>
                  updateValue("roomNumber", event.target.value)
                }
                placeholder="Contoh: 101"
                autoComplete="off"
                maxLength={20}
                className="uppercase"
                aria-invalid={Boolean(fieldErrors.roomNumber)}
                disabled={submitting}
                required
              />
              {fieldErrors.roomNumber ? (
                <p className="text-xs text-destructive">
                  {fieldErrors.roomNumber}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Nomor harus unik, huruf/angka/tanda hubung.
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="floor">
                Lantai <span className="text-destructive">*</span>
              </Label>
              <Input
                id="floor"
                type="number"
                inputMode="numeric"
                min={1}
                max={100}
                value={values.floor}
                onChange={(event) => updateValue("floor", event.target.value)}
                placeholder="Contoh: 1"
                aria-invalid={Boolean(fieldErrors.floor)}
                disabled={submitting}
                required
              />
              {fieldErrors.floor ? (
                <p className="text-xs text-destructive">{fieldErrors.floor}</p>
              ) : null}
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="roomTypeId">
                Tipe kamar <span className="text-destructive">*</span>
              </Label>
              <Select
                id="roomTypeId"
                value={values.roomTypeId}
                onChange={(event) =>
                  updateValue("roomTypeId", event.target.value)
                }
                aria-invalid={Boolean(fieldErrors.roomTypeId)}
                disabled={submitting}
                required
              >
                <option value="">Pilih tipe kamar</option>
                {roomTypes.map((roomType) => (
                  <option
                    key={roomType.id}
                    value={roomType.id}
                    disabled={
                      !roomType.isActive &&
                      roomType.id !== initialRoom?.roomTypeId
                    }
                  >
                    {roomType.name} · {formatCurrency(roomType.price)} / malam
                    {!roomType.isActive ? " (nonaktif)" : ""}
                  </option>
                ))}
              </Select>
              {fieldErrors.roomTypeId ? (
                <p className="text-xs text-destructive">
                  {fieldErrors.roomTypeId}
                </p>
              ) : null}
            </div>

            {mode === "create" ? (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="status">Status awal</Label>
                <Select
                  id="status"
                  value={values.status}
                  onChange={(event) =>
                    updateValue("status", event.target.value as RoomStatus)
                  }
                  disabled={submitting}
                >
                  {ROOM_STATUS_VALUES.map((status) => (
                    <option key={status} value={status}>
                      {roomStatusOptions[status].label}
                    </option>
                  ))}
                </Select>
                <p className="text-xs text-muted-foreground">
                  {roomStatusOptions[values.status].description}
                </p>
              </div>
            ) : null}

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="description">Deskripsi</Label>
              <Textarea
                id="description"
                value={values.description}
                onChange={(event) =>
                  updateValue("description", event.target.value)
                }
                placeholder="Catatan tambahan tentang kamar, misalnya pemandangan atau lokasi."
                maxLength={2_000}
                aria-invalid={Boolean(fieldErrors.description)}
                disabled={submitting}
              />
              {fieldErrors.description ? (
                <p className="text-xs text-destructive">
                  {fieldErrors.description}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Opsional, maksimal 2.000 karakter.
                </p>
              )}
            </div>
          </div>

          {selectedType ? (
            <div className="rounded-xl border bg-muted/30 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{selectedType.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {selectedType.capacity} tamu · {selectedType.size} m² ·{" "}
                    {selectedType._count.rooms} kamar terdaftar
                  </p>
                </div>
                <p className="text-sm font-semibold tabular-nums">
                  {formatCurrency(selectedType.price)}
                  <span className="text-xs font-normal text-muted-foreground">
                    {" "}
                    / malam
                  </span>
                </p>
              </div>
              {selectedType.facilities.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {selectedType.facilities.map((facility) => (
                    <span
                      key={facility}
                      className="rounded-full border bg-background px-2 py-0.5 text-[11px] text-muted-foreground"
                    >
                      {facility}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={submitting}
        >
          Batal
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {submitting
            ? "Menyimpan..."
            : mode === "create"
              ? "Simpan Kamar"
              : "Simpan Perubahan"}
        </Button>
      </div>
    </form>
  );
}
