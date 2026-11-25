"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  ContactRound,
  Info,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  SearchX,
  Users,
  X,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatNumber } from "@/lib/format";
import type { GuestInput, GuestListMeta, GuestWithCount } from "@/types/guest";

import { createGuest, listGuests, updateGuest } from "../api/guests-api";
import { DeleteGuestDialog } from "./delete-guest-dialog";
import { GuestFormDialog } from "./guest-form-dialog";
import { GuestsPagination } from "./guests-pagination";
import { GuestsTable } from "./guests-table";

export function GuestsPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const canManage =
    user?.role === "ADMIN" || user?.role === "CASHIER";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [guests, setGuests] = useState<GuestWithCount[]>([]);
  const [meta, setMeta] = useState<GuestListMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingGuest, setEditingGuest] = useState<GuestWithCount | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<GuestWithCount | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const result = await listGuests({
          q: debouncedSearch,
          page,
          pageSize,
        });

        if (!active) return;

        setGuests(result.guests);
        setMeta(
          result.meta
            ? {
                page: result.meta.page ?? page,
                pageSize: result.meta.pageSize ?? pageSize,
                total: result.meta.total,
                totalPages:
                  result.meta.totalPages ??
                  Math.max(1, Math.ceil(result.meta.total / pageSize)),
              }
            : {
                page,
                pageSize,
                total: result.guests.length,
                totalPages: 1,
              },
        );
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Tidak dapat memuat data tamu. Pastikan backend berjalan.",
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
  }, [debouncedSearch, page, pageSize, refreshKey]);

  function openCreateDialog() {
    setEditingGuest(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(guest: GuestWithCount) {
    setEditingGuest(guest);
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSubmit(input: GuestInput) {
    setSubmitting(true);
    setFormError(null);

    try {
      if (editingGuest) {
        await updateGuest(editingGuest.id, input);
        toast({
          variant: "success",
          title: "Data tamu diperbarui",
          description: `Perubahan data ${input.fullName} berhasil disimpan.`,
        });
      } else {
        await createGuest(input);
        setPage(1);
        toast({
          variant: "success",
          title: "Tamu ditambahkan",
          description: `${input.fullName} berhasil ditambahkan.`,
        });
      }

      setFormOpen(false);
      refresh();
    } catch (submitError) {
      const message = getApiErrorMessage(
        submitError,
        "Data tamu gagal disimpan. Silakan coba lagi.",
      );

      setFormError(message);
      toast({
        variant: "error",
        title: "Gagal menyimpan data tamu",
        description: message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleDeleted() {
    if (guests.length === 1 && page > 1) {
      setPage((current) => current - 1);
    } else {
      refresh();
    }
  }

  const pageReservations = guests.reduce(
    (sum, guest) => sum + guest._count.reservations,
    0,
  );
  const hasFilters = Boolean(search);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Manajemen Tamu
          </p>
          <h2 className="mt-1 font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
            Data Tamu
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Kelola identitas dan kontak tamu untuk kebutuhan reservasi. Tamu
            yang memiliki riwayat reservasi dilindungi dari penghapusan.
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
          {canManage ? (
            <Button type="button" size="sm" onClick={openCreateDialog}>
              <Plus aria-hidden="true" />
              Tambah Tamu
            </Button>
          ) : null}
        </div>
      </header>

      {user?.role === "CASHIER" ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertTitle>Akses Resepsionis</AlertTitle>
          <AlertDescription>
            Anda dapat melihat, menambah, dan memperbarui data tamu. Penghapusan
            hanya berlaku untuk tamu tanpa riwayat reservasi.
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Users className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Total tamu</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(meta?.total ?? 0)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm">
          <span className="flex size-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
            <ContactRound className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">
              Tamu di halaman ini
            </p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(guests.length)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm">
          <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <CalendarDays className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">
              Reservasi pada halaman ini
            </p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(pageReservations)}
            </p>
          </div>
        </div>
      </section>

      <div className="rounded-xl border bg-card p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="space-y-1.5">
            <Label
              htmlFor="guest-search"
              className="text-xs text-muted-foreground"
            >
              Cari tamu
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="guest-search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Nama, email, telepon, atau nomor identitas..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => {
                setSearch("");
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
          <AlertTitle>Gagal memuat data tamu</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            {error}
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              <RefreshCw aria-hidden="true" />
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {loading && guests.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : guests.length > 0 ? (
        <>
          <GuestsTable
            guests={guests}
            canManage={canManage}
            onEdit={openEditDialog}
            onDelete={(guest) => {
              setDeleteTarget(guest);
              setDeleteOpen(true);
            }}
          />

          {meta ? (
            <GuestsPagination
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
              <Users className="size-5" aria-hidden="true" />
            )}
          </span>
          <h3 className="mt-3 text-sm font-semibold">
            {hasFilters ? "Tidak ada tamu yang cocok" : "Belum ada data tamu"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted-foreground">
            {hasFilters
              ? "Coba ubah kata kunci pencarian atau reset filter."
              : "Tambahkan tamu pertama untuk mulai menyimpan identitas dan kontak."}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {hasFilters ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setPage(1);
                }}
              >
                Reset Pencarian
              </Button>
            ) : null}
            {canManage && !hasFilters ? (
              <Button type="button" size="sm" onClick={openCreateDialog}>
                <Plus aria-hidden="true" />
                Tambah Tamu
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <GuestFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        initial={editingGuest}
        submitting={submitting}
        error={formError}
        onSubmit={handleSubmit}
      />

      <DeleteGuestDialog
        key={deleteTarget?.id ?? "none"}
        guest={deleteTarget}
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
