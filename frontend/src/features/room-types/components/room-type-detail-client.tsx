"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BedDouble,
  CheckCircle2,
  DoorOpen,
  Info,
  LoaderCircle,
  Pencil,
  RefreshCw,
  Tags,
  Trash2,
  Users,
  Wrench,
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
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth";
import { RoomStatusBadge } from "@/features/rooms";
import { listRooms } from "@/features/rooms/api/rooms-api";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import type { Room, RoomTypeInput, RoomTypeWithCount } from "@/types/room";

import { getRoomType, updateRoomType } from "../api/room-types-api";
import { DeleteRoomTypeDialog } from "./delete-room-type-dialog";
import { RoomTypeFormDialog } from "./room-type-form-dialog";

export function RoomTypeDetailClient() {
  const params = useParams<{ id: string }>();
  const roomTypeId = params.id;
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [roomType, setRoomType] = useState<RoomTypeWithCount | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomsTotal, setRoomsTotal] = useState(0);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [editOpen, setEditOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      setRoomsError(null);

      try {
        const data = await getRoomType(roomTypeId);

        if (!active) return;
        setRoomType(data);

        try {
          const result = await listRooms({
            roomTypeId,
            page: 1,
            pageSize: 100,
          });

          if (!active) return;

          setRooms(result.rooms);
          setRoomsTotal(result.meta?.total ?? result.rooms.length);
        } catch (roomsLoadError) {
          if (!active) return;
          setRooms([]);
          setRoomsTotal(0);
          setRoomsError(
            getApiErrorMessage(
              roomsLoadError,
              "Tidak dapat memuat daftar kamar untuk tipe ini.",
            ),
          );
        }
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Tidak dapat memuat detail tipe kamar. Pastikan backend berjalan.",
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
  }, [roomTypeId, refreshKey]);

  async function handleUpdate(input: RoomTypeInput) {
    if (!roomType) return;

    setSubmitting(true);
    setFormError(null);

    try {
      await updateRoomType(roomType.id, input);
      setEditOpen(false);
      refresh();
      toast({
        variant: "success",
        title: "Tipe kamar diperbarui",
        description: `Perubahan tipe ${input.name} berhasil disimpan.`,
      });
    } catch (updateError) {
      const message = getApiErrorMessage(
        updateError,
        "Perubahan tipe kamar gagal disimpan. Silakan coba lagi.",
      );

      setFormError(message);
      toast({
        variant: "error",
        title: "Gagal menyimpan tipe kamar",
        description: message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !roomType) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-44" />
        <Skeleton className="h-16 w-full" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-80 w-full lg:col-span-2" />
          <Skeleton className="h-80 w-full" />
        </div>
      </div>
    );
  }

  if (error || !roomType) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert variant="destructive">
          <AlertTitle>Detail tipe kamar tidak tersedia</AlertTitle>
          <AlertDescription>
            {error ?? "Tipe kamar tidak ditemukan."}
          </AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/dashboard/room-types">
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

  return (
    <div className="space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/dashboard/room-types">
            <ArrowLeft aria-hidden="true" />
            Kembali ke daftar tipe kamar
          </Link>
        </Button>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Detail Tipe Kamar
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <h2 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
                {roomType.name}
              </h2>
              {roomType.isActive ? (
                <Badge
                  variant="outline"
                  className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                >
                  Aktif
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  Nonaktif
                </Badge>
              )}
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {formatCurrency(roomType.price)} / malam · {roomType.capacity}{" "}
              tamu · {roomType.size} m² · {formatNumber(roomsTotal)} kamar
            </p>
          </div>

          {isAdmin ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setFormError(null);
                  setEditOpen(true);
                }}
              >
                <Pencil aria-hidden="true" />
                Edit Tipe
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
            </div>
          ) : null}
        </div>
      </div>

      {!isAdmin ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertDescription>
            Akses baca-saja untuk Resepsionis. Penambahan, perubahan harga, dan
            penghapusan tipe kamar hanya dapat dilakukan Admin.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Informasi Tipe Kamar</CardTitle>
            <CardDescription>
              Data harga, kapasitas, dan fasilitas yang melekat pada tipe ini.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Nama tipe</dt>
                <dd className="mt-0.5 text-sm font-medium">{roomType.name}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Harga per malam
                </dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums">
                  {formatCurrency(roomType.price)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Kapasitas</dt>
                <dd className="mt-0.5 text-sm font-medium">
                  {roomType.capacity} tamu
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Luas</dt>
                <dd className="mt-0.5 text-sm font-medium">
                  {roomType.size} m²
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Kamar menggunakan tipe
                </dt>
                <dd className="mt-0.5 text-sm font-medium">
                  {formatNumber(roomType._count.rooms)} kamar
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Status</dt>
                <dd className="mt-0.5 text-sm font-medium">
                  {roomType.isActive ? "Aktif" : "Nonaktif"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Terakhir diperbarui
                </dt>
                <dd className="mt-0.5 text-sm font-medium">
                  {formatDateTime(roomType.updatedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Dibuat</dt>
                <dd className="mt-0.5 text-sm font-medium">
                  {formatDateTime(roomType.createdAt)}
                </dd>
              </div>
            </dl>

            <div>
              <p className="text-xs text-muted-foreground">Deskripsi</p>
              <p className="mt-1 text-sm leading-6">
                {roomType.description ||
                  "Belum ada deskripsi untuk tipe kamar ini."}
              </p>
            </div>

            <div>
              <p className="text-xs text-muted-foreground">Fasilitas</p>
              {roomType.facilities.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {roomType.facilities.map((facility) => (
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
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Tags
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                Harga & Kapasitas
              </CardTitle>
              <CardDescription>
                Acuan harga menginap per malam.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-2xl font-semibold tabular-nums">
                {formatCurrency(roomType.price)}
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
                    {roomType.capacity} tamu
                  </p>
                </div>
                <div className="rounded-lg bg-muted/50 p-2.5">
                  <p className="text-muted-foreground">Luas</p>
                  <p className="mt-0.5 flex items-center gap-1 font-medium">
                    <BedDouble className="size-3.5" aria-hidden="true" />
                    {roomType.size} m²
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
                <span className="text-muted-foreground">
                  Kamar menggunakan tipe
                </span>
                <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                  <DoorOpen className="size-3.5" aria-hidden="true" />
                  {formatNumber(roomType._count.rooms)}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status Tipe</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {roomType.isActive ? (
                <Alert variant="success">
                  <CheckCircle2 aria-hidden="true" />
                  <AlertDescription>
                    Tipe aktif dan dapat dipilih saat membuat kamar baru.
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert variant="warning">
                  <Wrench aria-hidden="true" />
                  <AlertDescription>
                    Tipe nonaktif. Kamar yang sudah memakainya tetap ada, tetapi
                    tipe ini tidak dapat dipakai untuk kamar baru.
                  </AlertDescription>
                </Alert>
              )}
              <p className="text-xs leading-5 text-muted-foreground">
                Penghapusan permanen hanya dimungkinkan bila tidak ada kamar
                yang masih menggunakan tipe ini.
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="lg:col-span-3">
          <CardHeader className="flex-row items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle>Kamar dengan Tipe Ini</CardTitle>
              <CardDescription>
                Kamar yang saat ini menggunakan tipe {roomType.name}. Maksimal
                100 kamar ditampilkan.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="shrink-0 tabular-nums">
              {formatNumber(roomsTotal)} kamar
            </Badge>
          </CardHeader>
          <CardContent>
            {roomsError ? (
              <Alert variant="destructive">
                <AlertTitle>Daftar kamar gagal dimuat</AlertTitle>
                <AlertDescription className="flex flex-col items-start gap-3">
                  {roomsError}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={refresh}
                  >
                    <RefreshCw aria-hidden="true" />
                    Coba Lagi
                  </Button>
                </AlertDescription>
              </Alert>
            ) : rooms.length > 0 ? (
              <div className="space-y-3">
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-4">Nomor</TableHead>
                        <TableHead>Lantai</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Reservasi</TableHead>
                        <TableHead>Deskripsi</TableHead>
                        <TableHead className="pr-4 text-right">Aksi</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rooms.map((room) => (
                        <TableRow key={room.id}>
                          <TableCell className="pl-4 font-medium">
                            {room.roomNumber}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {room.floor}
                          </TableCell>
                          <TableCell>
                            <RoomStatusBadge status={room.status} />
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {formatNumber(room._count.reservations)}
                          </TableCell>
                          <TableCell className="max-w-64 truncate text-muted-foreground">
                            {room.description || "-"}
                          </TableCell>
                          <TableCell className="pr-4 text-right">
                            <Button asChild variant="ghost" size="sm">
                              <Link href={`/dashboard/rooms/${room.id}`}>
                                Detail
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {roomsTotal > rooms.length ? (
                  <p className="text-xs text-muted-foreground">
                    Menampilkan {formatNumber(rooms.length)} dari{" "}
                    {formatNumber(roomsTotal)} kamar. Buka Manajemen Kamar untuk
                    melihat seluruh data.
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed px-4 py-10 text-center">
                <DoorOpen
                  className="mx-auto mb-2 size-5 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="text-sm text-muted-foreground">
                  Belum ada kamar yang menggunakan tipe ini.
                </p>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="mt-3"
                >
                  <Link href="/dashboard/rooms">Buka Manajemen Kamar</Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          Menyegarkan data tipe kamar...
        </div>
      ) : null}

      <RoomTypeFormDialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setFormError(null);
        }}
        initial={roomType}
        submitting={submitting}
        error={formError}
        onSubmit={handleUpdate}
      />
      <DeleteRoomTypeDialog
        key={roomType.id}
        roomType={roomType}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={() => {
          router.push("/dashboard/room-types");
        }}
      />
    </div>
  );
}
