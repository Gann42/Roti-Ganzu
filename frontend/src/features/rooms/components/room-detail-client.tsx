"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BedDouble,
  CalendarDays,
  CheckCircle2,
  Info,
  LoaderCircle,
  Pencil,
  RefreshCw,
  Tags,
  Trash2,
  Users,
  Wrench,
  X,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuth } from "@/features/auth";
import { listRoomTypes } from "@/features/room-types/api/room-types-api";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateOnly, formatDateTime } from "@/lib/format";
import type { Room, RoomInput, RoomTypeWithCount } from "@/types/room";

import { getRoom, updateRoom } from "../api/rooms-api";
import { reservationStatusLabels } from "../room-status";
import { ChangeStatusDialog } from "./change-status-dialog";
import { DeleteRoomDialog } from "./delete-room-dialog";
import { RoomForm } from "./room-form";
import { RoomStatusBadge } from "./room-status-badge";

const reservationBadgeClass: Record<string, string> = {
  PENDING:
    "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  CONFIRMED:
    "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  CHECKED_IN:
    "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  CHECKED_OUT: "border-border bg-muted text-muted-foreground",
  CANCELLED:
    "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

export function RoomDetailClient() {
  const params = useParams<{ id: string }>();
  const roomId = params.id;
  const router = useRouter();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const [room, setRoom] = useState<Room | null>(null);
  const [roomTypes, setRoomTypes] = useState<RoomTypeWithCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [editing, setEditing] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("edit") === "1",
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const [roomData, typeResult] = await Promise.all([
          getRoom(roomId),
          listRoomTypes(),
        ]);

        if (!active) return;

        setRoom(roomData);
        setRoomTypes(typeResult.roomTypes);
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Tidak dapat memuat detail kamar. Pastikan backend berjalan.",
          ),
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [roomId, refreshKey]);

  async function handleUpdate(input: RoomInput) {
    if (!room) return;

    setSubmitting(true);
    setFormError(null);

    try {
      await updateRoom(room.id, {
        roomNumber: input.roomNumber,
        roomTypeId: input.roomTypeId,
        floor: input.floor,
        description: input.description,
      });
      setEditing(false);
      refresh();
    } catch (updateError) {
      setFormError(
        getApiErrorMessage(
          updateError,
          "Perubahan kamar gagal disimpan. Silakan coba lagi.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !room) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-16 w-full" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-72 w-full lg:col-span-2" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (error || !room) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert variant="destructive">
          <AlertTitle>Detail kamar tidak tersedia</AlertTitle>
          <AlertDescription>{error ?? "Kamar tidak ditemukan."}</AlertDescription>
        </Alert>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/dashboard/rooms">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
          <Button type="button" onClick={refresh}>
            <RefreshCw aria-hidden="true" />
            Coba Lagi
          </Button>
        </div>
      </div>
    );
  }

  const reservations = room.reservations ?? [];

  return (
    <div className="space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/dashboard/rooms">
            <ArrowLeft aria-hidden="true" />
            Kembali ke daftar kamar
          </Link>
        </Button>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Detail Kamar
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <h2 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
                Kamar {room.roomNumber}
              </h2>
              <RoomStatusBadge status={room.status} />
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Lantai {room.floor} · {room.roomType.name} ·{" "}
              {room.roomType.capacity} tamu · {room.roomType.size} m²
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {isAdmin ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setFormError(null);
                    setEditing((current) => !current);
                  }}
                >
                  {editing ? (
                    <X aria-hidden="true" />
                  ) : (
                    <Pencil aria-hidden="true" />
                  )}
                  {editing ? "Tutup Form" : "Edit Kamar"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setStatusOpen(true)}
                >
                  <RefreshCw aria-hidden="true" />
                  Ubah Status
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 aria-hidden="true" />
                  Hapus
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {!isAdmin ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertDescription>
            Akses baca-saja untuk Resepsionis. Perubahan data kamar dan harga
            hanya dapat dilakukan Admin.
          </AlertDescription>
        </Alert>
      ) : null}

      {editing && isAdmin ? (
        <RoomForm
          key={`${room.id}-${room.updatedAt}`}
          mode="edit"
          roomTypes={roomTypes}
          initialRoom={room}
          submitting={submitting}
          error={formError}
          onSubmit={handleUpdate}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Informasi Kamar</CardTitle>
              <CardDescription>
                Data fisik kamar dan informasi yang melekat pada tipe kamar.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">Nomor kamar</dt>
                  <dd className="mt-0.5 text-sm font-medium">
                    {room.roomNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Lantai</dt>
                  <dd className="mt-0.5 text-sm font-medium">{room.floor}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Tipe kamar</dt>
                  <dd className="mt-0.5 text-sm font-medium">
                    {room.roomType.name}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Kapasitas</dt>
                  <dd className="mt-0.5 text-sm font-medium">
                    {room.roomType.capacity} tamu
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Luas</dt>
                  <dd className="mt-0.5 text-sm font-medium">
                    {room.roomType.size} m²
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Harga per malam
                  </dt>
                  <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                    {formatCurrency(room.roomType.price)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Riwayat reservasi
                  </dt>
                  <dd className="mt-0.5 text-sm font-medium">
                    {room._count.reservations} reservasi
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">
                    Terakhir diperbarui
                  </dt>
                  <dd className="mt-0.5 text-sm font-medium">
                    {formatDateTime(room.updatedAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Dibuat</dt>
                  <dd className="mt-0.5 text-sm font-medium">
                    {formatDateTime(room.createdAt)}
                  </dd>
                </div>
              </dl>

              <div>
                <p className="text-xs text-muted-foreground">Deskripsi</p>
                <p className="mt-1 text-sm leading-6">
                  {room.description || "Belum ada deskripsi untuk kamar ini."}
                </p>
              </div>

              <div>
                <p className="text-xs text-muted-foreground">Fasilitas</p>
                {room.roomType.facilities.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {room.roomType.facilities.map((facility) => (
                      <span
                        key={facility}
                        className="rounded-full border bg-muted/40 px-2.5 py-1 text-xs text-foreground"
                      >
                        {facility}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Belum ada fasilitas tercatat.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2">
                    <Tags className="size-4 text-muted-foreground" aria-hidden="true" />
                    Tipe Kamar
                  </CardTitle>
                  <CardDescription>{room.roomType.name}</CardDescription>
                </div>
                {room.roomType.isActive ? (
                  <Badge variant="secondary" className="text-[10px]">
                    Aktif
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px]">
                    Nonaktif
                  </Badge>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-2xl font-semibold tabular-nums">
                  {formatCurrency(room.roomType.price)}
                  <span className="text-xs font-normal text-muted-foreground">
                    {" "}
                    / malam
                  </span>
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-muted/50 p-2.5">
                    <p className="text-muted-foreground">Kapasitas</p>
                    <p className="mt-0.5 flex items-center gap-1 font-medium">
                      <Users className="size-3.5" aria-hidden="true" />
                      {room.roomType.capacity} tamu
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-2.5">
                    <p className="text-muted-foreground">Luas</p>
                    <p className="mt-0.5 flex items-center gap-1 font-medium">
                      <BedDouble className="size-3.5" aria-hidden="true" />
                      {room.roomType.size} m²
                    </p>
                  </div>
                </div>
                <p className="text-xs leading-5 text-muted-foreground">
                  {room.roomType.description || "Tidak ada deskripsi tipe."}
                </p>
                {room.roomType.isActive ? null : (
                  <Alert variant="warning">
                    <Wrench aria-hidden="true" />
                    <AlertDescription>
                      Tipe kamar nonaktif. Kamar tetap ada, tetapi tipe ini tidak
                      dapat dipakai untuk kamar baru.
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CalendarDays
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  Ketersediaan
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm leading-6 text-muted-foreground">
                <p className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-1 size-4 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                  Status fisik:{" "}
                  <strong className="text-foreground">
                    {room.status === "AVAILABLE"
                      ? "Tersedia"
                      : room.status === "OCCUPIED"
                        ? "Terisi"
                        : room.status === "CLEANING"
                          ? "Dibersihkan"
                          : "Perawatan"}
                  </strong>
                </p>
                <p>
                  Ketersediaan berdasarkan tanggal dihitung dari irisan
                  reservasi aktif dan akan diterapkan saat membuat reservasi.
                </p>
              </CardContent>
            </Card>
          </div>

          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Riwayat Reservasi</CardTitle>
              <CardDescription>
                Maksimal lima reservasi terakhir untuk kamar ini.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {reservations.length > 0 ? (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Kode</TableHead>
                        <TableHead>Tamu</TableHead>
                        <TableHead>Check-in</TableHead>
                        <TableHead>Check-out</TableHead>
                        <TableHead>Tamu</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {reservations.map((reservation) => (
                        <TableRow key={reservation.id}>
                          <TableCell className="font-medium">
                            {reservation.reservationCode}
                          </TableCell>
                          <TableCell>
                            {reservation.guest.fullName}
                          </TableCell>
                          <TableCell>
                            {formatDateOnly(reservation.checkInDate)}
                          </TableCell>
                          <TableCell>
                            {formatDateOnly(reservation.checkOutDate)}
                          </TableCell>
                          <TableCell>
                            {reservation.numberOfGuests} orang
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={
                                reservationBadgeClass[reservation.status] ??
                                "text-muted-foreground"
                              }
                            >
                              {reservationStatusLabels[reservation.status]}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed px-4 py-8 text-center">
                  <CalendarDays
                    className="mx-auto mb-2 size-5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="text-sm text-muted-foreground">
                    Kamar ini belum memiliki riwayat reservasi. Data boleh
                    dihapus permanen selama tidak ada relasi lain.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          Menyegarkan data kamar...
        </div>
      ) : null}

      <ChangeStatusDialog
        room={room}
        open={statusOpen}
        onOpenChange={setStatusOpen}
        onUpdated={refresh}
      />
      <DeleteRoomDialog
        room={room}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={() => router.push("/dashboard/rooms")}
      />
    </div>
  );
}
