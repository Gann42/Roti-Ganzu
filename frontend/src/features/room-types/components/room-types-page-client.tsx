"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  DoorOpen,
  Eye,
  Info,
  LoaderCircle,
  Pencil,
  Plus,
  Power,
  PowerOff,
  RefreshCw,
  Search,
  SearchX,
  Tags,
  Trash2,
  Users,
  X,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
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
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { RoomTypeInput, RoomTypeWithCount } from "@/types/room";

import {
  createRoomType,
  listRoomTypes,
  updateRoomType,
  updateRoomTypeStatus,
} from "../api/room-types-api";
import { DeleteRoomTypeDialog } from "./delete-room-type-dialog";
import { RoomTypeFormDialog } from "./room-type-form-dialog";
import { RoomTypesPagination } from "./room-types-pagination";

interface RoomTypeListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  active: number;
}

export function RoomTypesPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [activeFilter, setActiveFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [roomTypes, setRoomTypes] = useState<RoomTypeWithCount[]>([]);
  const [meta, setMeta] = useState<RoomTypeListMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingType, setEditingType] = useState<RoomTypeWithCount | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [statusTarget, setStatusTarget] = useState<RoomTypeWithCount | null>(
    null,
  );
  const [statusOpen, setStatusOpen] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<RoomTypeWithCount | null>(
    null,
  );
  const [deleteOpen, setDeleteOpen] = useState(false);

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const result = await listRoomTypes({
          q: debouncedSearch,
          isActive:
            activeFilter === ""
              ? undefined
              : activeFilter === "true",
          page,
          pageSize,
        });

        if (!active) return;

        setRoomTypes(result.roomTypes);
        setMeta(
          result.meta
            ? {
                page: result.meta.page ?? page,
                pageSize: result.meta.pageSize ?? pageSize,
                total: result.meta.total,
                totalPages:
                  result.meta.totalPages ??
                  Math.max(1, Math.ceil(result.meta.total / pageSize)),
                active: result.meta.active,
              }
            : {
                page,
                pageSize,
                total: result.roomTypes.length,
                totalPages: 1,
                active: result.roomTypes.filter((type) => type.isActive)
                  .length,
              },
        );
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Tidak dapat memuat tipe kamar. Pastikan backend berjalan.",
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
  }, [debouncedSearch, activeFilter, page, pageSize, refreshKey]);

  function openCreateDialog() {
    setEditingType(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(roomType: RoomTypeWithCount) {
    setEditingType(roomType);
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSubmit(input: RoomTypeInput) {
    setSubmitting(true);
    setFormError(null);

    try {
      if (editingType) {
        await updateRoomType(editingType.id, input);
        toast({
          variant: "success",
          title: "Tipe kamar diperbarui",
          description: `Perubahan tipe ${input.name} berhasil disimpan.`,
        });
      } else {
        await createRoomType(input);
        setPage(1);
        toast({
          variant: "success",
          title: "Tipe kamar ditambahkan",
          description: `${input.name} berhasil ditambahkan.`,
        });
      }

      setFormOpen(false);
      refresh();
    } catch (submitError) {
      const message = getApiErrorMessage(
        submitError,
        "Tipe kamar gagal disimpan. Silakan coba lagi.",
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

  function openStatusDialog(roomType: RoomTypeWithCount) {
    setStatusTarget(roomType);
    setStatusError(null);
    setStatusOpen(true);
  }

  async function handleToggleStatus() {
    if (!statusTarget) return;

    setToggling(true);
    setStatusError(null);

    try {
      const nextActive = !statusTarget.isActive;
      await updateRoomTypeStatus(statusTarget.id, nextActive);
      setStatusOpen(false);
      refresh();
      toast({
        variant: "success",
        title: nextActive ? "Tipe kamar diaktifkan" : "Tipe kamar dinonaktifkan",
        description: `${statusTarget.name} berhasil ${nextActive ? "diaktifkan" : "dinonaktifkan"}.`,
      });
    } catch (toggleError) {
      const message = getApiErrorMessage(
        toggleError,
        "Status tipe kamar gagal diubah. Silakan coba lagi.",
      );

      setStatusError(message);
      toast({
        variant: "error",
        title: "Gagal mengubah status",
        description: message,
      });
    } finally {
      setToggling(false);
    }
  }

  function handleDeleted() {
    if (roomTypes.length === 1 && page > 1) {
      setPage((current) => current - 1);
    } else {
      refresh();
    }
  }

  const totalRooms = roomTypes.reduce(
    (sum, roomType) => sum + roomType._count.rooms,
    0,
  );
  const hasFilters = Boolean(search || activeFilter);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Manajemen Kamar
          </p>
          <h2 className="mt-1 font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
            Tipe Kamar
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Atur harga, kapasitas, luas, dan fasilitas tipe kamar. Tipe yang
            dinonaktifkan tetap tersimpan untuk riwayat data.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={loading}
          >
            {loading ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw aria-hidden="true" />
            )}
            Muat Ulang
          </Button>
          {isAdmin ? (
            <Button type="button" size="sm" onClick={openCreateDialog}>
              <Plus aria-hidden="true" />
              Tambah Tipe
            </Button>
          ) : null}
        </div>
      </header>

      {!isAdmin ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertTitle>Akses baca-saja</AlertTitle>
          <AlertDescription>
            Anda masuk sebagai Resepsionis. Informasi harga dan fasilitas dapat
            dilihat, tetapi penambahan, perubahan harga, dan penonaktifan hanya
            dapat dilakukan Admin.
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Tags className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Total tipe</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(meta?.total ?? 0)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm">
          <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Power className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Tipe aktif</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(meta?.active ?? 0)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm">
          <span className="flex size-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <DoorOpen className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">
              Kamar pada halaman ini
            </p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(totalRooms)}
            </p>
          </div>
        </div>
      </section>

      <div className="rounded-xl border bg-card p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_200px_auto]">
          <div className="space-y-1.5">
            <Label
              htmlFor="type-search"
              className="text-xs text-muted-foreground"
            >
              Cari tipe kamar
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="type-search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Nama atau deskripsi tipe..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="type-active-filter"
              className="text-xs text-muted-foreground"
            >
              Status
            </Label>
            <Select
              id="type-active-filter"
              value={activeFilter}
              onChange={(event) => {
                setActiveFilter(event.target.value as "" | "true" | "false");
                setPage(1);
              }}
            >
              <option value="">Semua status</option>
              <option value="true">Aktif</option>
              <option value="false">Nonaktif</option>
            </Select>
          </div>

          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => {
                setSearch("");
                setActiveFilter("");
                setPage(1);
              }}
              disabled={!hasFilters}
            >
              <X aria-hidden="true" />
              Reset
            </Button>
          </div>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat tipe kamar</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            {error}
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              <RefreshCw aria-hidden="true" />
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {loading && roomTypes.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : roomTypes.length > 0 ? (
        <>
          <div className="hidden rounded-xl border bg-card shadow-sm md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Tipe Kamar</TableHead>
                  <TableHead>Harga / malam</TableHead>
                  <TableHead>Kapasitas</TableHead>
                  <TableHead>Luas</TableHead>
                  <TableHead>Fasilitas</TableHead>
                  <TableHead>Kamar</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-5 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roomTypes.map((roomType) => (
                  <TableRow key={roomType.id}>
                    <TableCell className="max-w-64 pl-5">
                      <Link
                        href={`/dashboard/room-types/${roomType.id}`}
                        className="block truncate font-medium hover:underline"
                      >
                        {roomType.name}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {roomType.description || "Tanpa deskripsi"}
                      </p>
                    </TableCell>
                    <TableCell className="font-medium tabular-nums">
                      {formatCurrency(roomType.price)}
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5">
                        <Users
                          className="size-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                        {roomType.capacity}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {roomType.size} m²
                    </TableCell>
                    <TableCell>
                      {roomType.facilities.length > 0 ? (
                        <div className="flex max-w-52 flex-wrap gap-1">
                          {roomType.facilities.slice(0, 2).map((facility) => (
                            <Badge
                              key={facility}
                              variant="outline"
                              className="font-normal"
                            >
                              {facility}
                            </Badge>
                          ))}
                          {roomType.facilities.length > 2 ? (
                            <Badge variant="secondary" className="font-normal">
                              +{roomType.facilities.length - 2}
                            </Badge>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {roomType._count.rooms}
                    </TableCell>
                    <TableCell>
                      {roomType.isActive ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        >
                          Aktif
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-muted-foreground"
                        >
                          Nonaktif
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          asChild
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          title="Lihat detail"
                        >
                          <Link
                            href={`/dashboard/room-types/${roomType.id}`}
                            aria-label={`Lihat detail tipe kamar ${roomType.name}`}
                          >
                            <Eye aria-hidden="true" />
                          </Link>
                        </Button>
                        {isAdmin ? (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              onClick={() => openEditDialog(roomType)}
                              title="Edit tipe kamar"
                              aria-label={`Edit tipe kamar ${roomType.name}`}
                            >
                              <Pencil aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className={
                                roomType.isActive
                                  ? "size-8 text-destructive hover:text-destructive"
                                  : "size-8 text-emerald-600 hover:text-emerald-600"
                              }
                              onClick={() => openStatusDialog(roomType)}
                              title={
                                roomType.isActive ? "Nonaktifkan" : "Aktifkan"
                              }
                              aria-label={`${roomType.isActive ? "Nonaktifkan" : "Aktifkan"} tipe kamar ${roomType.name}`}
                            >
                              {roomType.isActive ? (
                                <PowerOff aria-hidden="true" />
                              ) : (
                                <Power aria-hidden="true" />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8 text-destructive hover:text-destructive"
                              onClick={() => {
                                setDeleteTarget(roomType);
                                setDeleteOpen(true);
                              }}
                              title="Hapus tipe kamar"
                              aria-label={`Hapus tipe kamar ${roomType.name}`}
                            >
                              <Trash2 aria-hidden="true" />
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="grid gap-3 md:hidden">
            {roomTypes.map((roomType) => (
              <div
                key={roomType.id}
                className="rounded-xl border bg-card p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/dashboard/room-types/${roomType.id}`}
                      className="font-semibold hover:underline"
                    >
                      {roomType.name}
                    </Link>
                    <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                      {roomType.description || "Tanpa deskripsi"}
                    </p>
                  </div>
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

                <p className="mt-3 text-xl font-semibold tabular-nums">
                  {formatCurrency(roomType.price)}
                  <span className="text-xs font-normal text-muted-foreground">
                    {" "}
                    / malam
                  </span>
                </p>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-3 text-xs">
                  <div>
                    <p className="text-muted-foreground">Kapasitas</p>
                    <p className="font-medium">{roomType.capacity} tamu</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Luas</p>
                    <p className="font-medium">{roomType.size} m²</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Kamar</p>
                    <p className="font-medium">{roomType._count.rooms}</p>
                  </div>
                </div>

                {roomType.facilities.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {roomType.facilities.slice(0, 4).map((facility) => (
                      <Badge
                        key={facility}
                        variant="outline"
                        className="font-normal"
                      >
                        {facility}
                      </Badge>
                    ))}
                    {roomType.facilities.length > 4 ? (
                      <Badge variant="secondary" className="font-normal">
                        +{roomType.facilities.length - 4}
                      </Badge>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`/dashboard/room-types/${roomType.id}`}
                      aria-label={`Lihat detail tipe kamar ${roomType.name}`}
                    >
                      <Eye aria-hidden="true" />
                      Detail
                    </Link>
                  </Button>
                  {isAdmin ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditDialog(roomType)}
                      >
                        <Pencil aria-hidden="true" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openStatusDialog(roomType)}
                      >
                        {roomType.isActive ? (
                          <PowerOff aria-hidden="true" />
                        ) : (
                          <Power aria-hidden="true" />
                        )}
                        {roomType.isActive ? "Nonaktifkan" : "Aktifkan"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          setDeleteTarget(roomType);
                          setDeleteOpen(true);
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                        Hapus
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          {meta ? (
            <RoomTypesPagination
              page={meta.page}
              pageSize={meta.pageSize}
              total={meta.total}
              totalPages={meta.totalPages}
              disabled={loading}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          ) : null}
        </>
      ) : !error ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            {hasFilters ? (
              <SearchX className="size-5" aria-hidden="true" />
            ) : (
              <Tags className="size-5" aria-hidden="true" />
            )}
          </span>
          <h3 className="mt-3 text-sm font-semibold">
            {hasFilters
              ? "Tidak ada tipe kamar yang cocok"
              : "Belum ada tipe kamar"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted-foreground">
            {hasFilters
              ? "Coba ubah kata kunci atau reset filter."
              : "Tambahkan tipe kamar pertama untuk menentukan harga dan kapasitas."}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {hasFilters ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setActiveFilter("");
                  setPage(1);
                }}
              >
                Reset Filter
              </Button>
            ) : null}
            {isAdmin && !hasFilters ? (
              <Button type="button" size="sm" onClick={openCreateDialog}>
                <Plus aria-hidden="true" />
                Tambah Tipe Kamar
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <RoomTypeFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        initial={editingType}
        submitting={submitting}
        error={formError}
        onSubmit={handleSubmit}
      />

      <Dialog
        open={statusOpen}
        onOpenChange={(nextOpen) => {
          if (!toggling) setStatusOpen(nextOpen);
        }}
        title={
          statusTarget?.isActive
            ? `Nonaktifkan tipe ${statusTarget.name}?`
            : `Aktifkan tipe ${statusTarget?.name ?? ""}?`
        }
        description={
          statusTarget?.isActive
            ? "Tipe kamar tidak dihapus. Kamar yang sudah memakainya tetap ada, tetapi tipe ini tidak dapat dipakai untuk kamar baru."
            : "Tipe kamar akan tersedia kembali untuk pembuatan kamar baru."
        }
        size="sm"
      >
        <div className="space-y-4">
          {statusError ? (
            <Alert variant="destructive">
              <AlertDescription>{statusError}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setStatusOpen(false)}
              disabled={toggling}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant={statusTarget?.isActive ? "destructive" : "default"}
              onClick={handleToggleStatus}
              disabled={toggling}
            >
              {toggling ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : statusTarget?.isActive ? (
                <PowerOff aria-hidden="true" />
              ) : (
                <Power aria-hidden="true" />
              )}
              {toggling
                ? "Menyimpan..."
                : statusTarget?.isActive
                  ? "Nonaktifkan"
                  : "Aktifkan"}
            </Button>
          </div>
        </div>
      </Dialog>

      <DeleteRoomTypeDialog
        key={deleteTarget?.id ?? "none"}
        roomType={deleteTarget}
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) setDeleteTarget(null);
        }}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
