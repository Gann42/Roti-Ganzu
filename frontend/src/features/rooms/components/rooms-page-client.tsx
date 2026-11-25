"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BedDouble,
  BrushCleaning,
  CheckCircle2,
  Info,
  LoaderCircle,
  Plus,
  RefreshCw,
  SearchX,
  Users,
  Wrench,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth";
import { listRoomTypes } from "@/features/room-types/api/room-types-api";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatNumber } from "@/lib/format";
import type {
  Room,
  RoomInput,
  RoomListMeta,
  RoomStatus,
  RoomTypeWithCount,
} from "@/types/room";

import { createRoom, listRooms, updateRoom } from "../api/rooms-api";
import { ChangeStatusDialog } from "./change-status-dialog";
import { DeleteRoomDialog } from "./delete-room-dialog";
import { RoomFormDialog } from "./room-form-dialog";
import { RoomsFilters } from "./rooms-filters";
import { RoomsPagination } from "./rooms-pagination";
import { RoomsTable } from "./rooms-table";

interface RoomsData {
  rooms: Room[];
  meta: RoomListMeta;
}

const summaryCards = [
  {
    key: "total",
    label: "Total",
    icon: BedDouble,
    tone: "bg-primary/10 text-primary",
  },
  {
    key: "AVAILABLE",
    label: "Tersedia",
    icon: CheckCircle2,
    tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  {
    key: "OCCUPIED",
    label: "Terisi",
    icon: Users,
    tone: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  },
  {
    key: "CLEANING",
    label: "Dibersihkan",
    icon: BrushCleaning,
    tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  {
    key: "MAINTENANCE",
    label: "Perawatan",
    icon: Wrench,
    tone: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  },
] as const;

export function RoomsPageClient() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [roomTypeId, setRoomTypeId] = useState("");
  const [floor, setFloor] = useState("");
  const [status, setStatus] = useState<RoomStatus | "">("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [data, setData] = useState<RoomsData | null>(null);
  const [roomTypes, setRoomTypes] = useState<RoomTypeWithCount[]>([]);
  const [roomTypesLoading, setRoomTypesLoading] = useState(true);
  const [roomTypesError, setRoomTypesError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [statusRoom, setStatusRoom] = useState<Room | null>(null);
  const [statusOpen, setStatusOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Room | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;

    listRoomTypes({ pageSize: 100 })
      .then((result) => {
        if (active) setRoomTypes(result.roomTypes);
      })
      .catch((loadError) => {
        if (!active) return;
        setRoomTypesError(
          getApiErrorMessage(
            loadError,
            "Tidak dapat memuat tipe kamar. Filter tipe dan form kamar membutuhkan data ini.",
          ),
        );
      })
      .finally(() => {
        if (active) setRoomTypesLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const result = await listRooms({
          q: debouncedSearch,
          roomTypeId,
          floor,
          status,
          page,
          pageSize,
        });

        if (!active) return;

        if (!result.meta) {
          throw new Error("Metadata kamar tidak tersedia.");
        }

        setData({ rooms: result.rooms, meta: result.meta });
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Tidak dapat memuat daftar kamar. Pastikan backend berjalan.",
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
  }, [
    debouncedSearch,
    roomTypeId,
    floor,
    status,
    page,
    pageSize,
    refreshKey,
  ]);

  function resetFilters() {
    setSearch("");
    setRoomTypeId("");
    setFloor("");
    setStatus("");
    setPage(1);
  }

  const hasFilters = Boolean(search || roomTypeId || floor || status);

  function openCreateDialog() {
    setEditingRoom(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(room: Room) {
    setEditingRoom(room);
    setFormError(null);
    setFormOpen(true);
  }

  async function handleFormSubmit(input: RoomInput) {
    setFormSubmitting(true);
    setFormError(null);

    try {
      if (editingRoom) {
        await updateRoom(editingRoom.id, input);
        refresh();
      } else {
        await createRoom(input);
        setPage(1);
        refresh();
      }

      setFormOpen(false);
      setEditingRoom(null);
    } catch (submitError) {
      setFormError(
        getApiErrorMessage(
          submitError,
          editingRoom
            ? "Perubahan kamar gagal disimpan. Silakan coba lagi."
            : "Kamar gagal ditambahkan. Silakan coba lagi.",
        ),
      );
    } finally {
      setFormSubmitting(false);
    }
  }

  function handleDeleted() {
    if (data && data.rooms.length === 1 && page > 1) {
      setPage((current) => current - 1);
    } else {
      refresh();
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Manajemen Kamar
          </p>
          <h2 className="mt-1 font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
            Daftar Kamar
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Pantau status fisik kamar, cari berdasarkan nomor/tipe, dan kelola
            data kamar. Ketersediaan per tanggal dihitung terpisah saat
            reservasi.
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
              Tambah Kamar
            </Button>
          ) : null}
        </div>
      </header>

      {!isAdmin ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertTitle>Akses baca-saja</AlertTitle>
          <AlertDescription>
            Anda masuk sebagai Resepsionis. Data kamar dan status dapat dilihat,
            tetapi menambah, mengedit, mengubah status, dan menghapus kamar
            hanya dapat dilakukan Admin.
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {summaryCards.map((card) => {
          const value = data?.meta.stats[card.key] ?? 0;

          return (
            <div
              key={card.key}
              className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm"
            >
              <span
                className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${card.tone}`}
              >
                <card.icon className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] text-muted-foreground">
                  {card.label}
                </p>
                {loading && !data ? (
                  <Skeleton className="mt-1 h-5 w-8" />
                ) : (
                  <p className="text-lg font-semibold leading-tight tabular-nums">
                    {formatNumber(value)}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </section>

      <RoomsFilters
        q={search}
        onQChange={(value) => {
          setSearch(value);
          setPage(1);
        }}
        roomTypeId={roomTypeId}
        onRoomTypeIdChange={(value) => {
          setRoomTypeId(value);
          setPage(1);
        }}
        floor={floor}
        onFloorChange={(value) => {
          setFloor(value);
          setPage(1);
        }}
        status={status}
        onStatusChange={(value) => {
          setStatus(value);
          setPage(1);
        }}
        roomTypes={roomTypes}
        floors={data?.meta.floors ?? []}
        onReset={resetFilters}
      />

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat kamar</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            {error}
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
      ) : null}

      {loading && !data ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : data && data.rooms.length > 0 ? (
        <>
          <RoomsTable
            rooms={data.rooms}
            isAdmin={Boolean(isAdmin)}
            onEdit={openEditDialog}
            onStatusChange={(room) => {
              setStatusRoom(room);
              setStatusOpen(true);
            }}
            onDelete={(room) => {
              setDeleteTarget(room);
              setDeleteOpen(true);
            }}
          />
          <RoomsPagination
            page={data.meta.page}
            pageSize={data.meta.pageSize}
            total={data.meta.total}
            totalPages={data.meta.totalPages}
            disabled={loading}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </>
      ) : !error ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            {hasFilters ? (
              <SearchX className="size-5" aria-hidden="true" />
            ) : (
              <BedDouble className="size-5" aria-hidden="true" />
            )}
          </span>
          <h3 className="mt-3 text-sm font-semibold">
            {hasFilters ? "Tidak ada kamar yang cocok" : "Belum ada kamar"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted-foreground">
            {hasFilters
              ? "Coba ubah kata kunci atau reset filter untuk melihat kamar lainnya."
              : "Tambahkan kamar pertama untuk mulai mengelola inventaris hotel."}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {hasFilters ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={resetFilters}
              >
                Reset Filter
              </Button>
            ) : null}
            {isAdmin && !hasFilters ? (
              <Button type="button" size="sm" onClick={openCreateDialog}>
                <Plus aria-hidden="true" />
                Tambah Kamar
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <ChangeStatusDialog
        room={statusRoom}
        open={statusOpen}
        onOpenChange={setStatusOpen}
        onUpdated={refresh}
      />
      <RoomFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) {
            setEditingRoom(null);
            setFormError(null);
          }
        }}
        mode={editingRoom ? "edit" : "create"}
        room={editingRoom}
        roomTypes={roomTypes}
        loadingRoomTypes={roomTypesLoading}
        roomTypesError={roomTypesError}
        submitting={formSubmitting}
        error={formError}
        onSubmit={handleFormSubmit}
      />
      <DeleteRoomDialog
        room={deleteTarget}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
