"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Croissant,
  Info,
  LoaderCircle,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Tags,
  Trash2,
  X,
  XCircle,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { formatDateOnly, formatNumber } from "@/lib/format";
import type {
  CategoryItem,
  CategoryListMeta,
  CategoryPayload,
} from "@/types/category";

import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
  updateCategoryStatus,
} from "../api/categories-api";
import { CategoryFormDialog } from "./category-form-dialog";
import { DeleteCategoryDialog } from "./delete-category-dialog";

export function CategoriesPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [statusFilter, setStatusFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [meta, setMeta] = useState<CategoryListMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryItem | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<CategoryItem | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [togglingId, setTogglingId] = useState<string | null>(null);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const result = await listCategories({
          q: debouncedSearch,
          isActive: isAdmin ? statusFilter : "true",
          page,
          pageSize,
        });

        if (!active) return;
        setCategories(result.categories);
        setMeta(result.meta);
        setError(null);
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Gagal memuat daftar kategori produk GANZU BAKERY.",
          ),
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [debouncedSearch, statusFilter, isAdmin, page, pageSize, refreshKey]);

  function openCreateDialog() {
    setEditing(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(item: CategoryItem) {
    setEditing(item);
    setFormError(null);
    setFormOpen(true);
  }

  async function handleFormSubmit(input: CategoryPayload) {
    setFormSubmitting(true);
    setFormError(null);

    try {
      if (editing) {
        await updateCategory(editing.id, input);
        toast({
          variant: "success",
          title: "Kategori diperbarui",
          description: `Kategori "${input.name}" berhasil diperbarui.`,
        });
      } else {
        await createCategory(input);
        setPage(1);
        toast({
          variant: "success",
          title: "Kategori ditambahkan",
          description: `Kategori "${input.name}" berhasil ditambahkan.`,
        });
      }
      setFormOpen(false);
      refresh();
    } catch (submitError) {
      const message = getApiErrorMessage(
        submitError,
        "Gagal menyimpan kategori produk.",
      );
      setFormError(message);
      toast({
        variant: "error",
        title: "Gagal menyimpan kategori",
        description: message,
      });
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleToggleStatus(item: CategoryItem) {
    setTogglingId(item.id);
    try {
      const nextActive = !item.isActive;
      await updateCategoryStatus(item.id, nextActive);
      toast({
        variant: "success",
        title: nextActive ? "Kategori diaktifkan" : "Kategori dinonaktifkan",
        description: `Kategori "${item.name}" berhasil ${nextActive ? "diaktifkan" : "dinonaktifkan"}.`,
      });
      refresh();
    } catch (toggleError) {
      toast({
        variant: "error",
        title: "Gagal mengubah status kategori",
        description: getApiErrorMessage(
          toggleError,
          "Status kategori tidak dapat diubah.",
        ),
      });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleDeleteConfirm(id: string) {
    setDeleteSubmitting(true);
    setDeleteError(null);

    try {
      await deleteCategory(id);
      setDeleteOpen(false);
      setDeleteTarget(null);
      if (categories.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        refresh();
      }
      toast({
        variant: "success",
        title: "Kategori dihapus",
        description: "Kategori produk berhasil dihapus.",
      });
    } catch (err) {
      const message = getApiErrorMessage(err, "Gagal menghapus kategori.");
      setDeleteError(message);
      toast({
        variant: "error",
        title: "Penghapusan ditolak",
        description: message,
      });
    } finally {
      setDeleteSubmitting(false);
    }
  }

  const hasFilters = Boolean(search || (isAdmin && statusFilter));
  const summary = meta?.summary ?? {
    totalCategories: categories.length,
    activeCategories: 0,
    inactiveCategories: 0,
    totalLinkedProducts: 0,
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            GANZU BAKERY · Master Data
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">
              Kategori Produk
            </h2>
            {!isAdmin ? (
              <Badge variant="outline" className="text-[11px]">
                Mode Kasir · Baca Saja
              </Badge>
            ) : null}
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            {isAdmin
              ? "Kelola pengelompokan produk bakery (Bread, Cake, Pastry, Cookies, Donuts, Drinks) agar katalog dan kasir tertata rapi."
              : "Daftar kategori aktif GANZU BAKERY untuk mempermudah pencarian produk saat transaksi."}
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
              Tambah Kategori
            </Button>
          ) : null}
        </div>
      </header>

      {/* Banner jika BAKERY_DATABASE_URL belum dikonfigurasi */}
      {meta?.bakeryDatabaseReady === false ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertTitle>Database GANZU BAKERY Belum Terhubung</AlertTitle>
          <AlertDescription>
            <code>BAKERY_DATABASE_URL</code> belum diisi di{" "}
            <code>backend/.env</code>. Isi URL database PostgreSQL khusus
            GANZU BAKERY lalu jalankan migrasi &amp; seed agar seluruh kategori
            tersimpan tanpa menyentuh database Hotel lama.
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Summary Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Tags className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Total Kategori</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.totalCategories)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Kategori Aktif</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.activeCategories)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <XCircle className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">
              Kategori Nonaktif
            </p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.inactiveCategories)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
            <Croissant className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Total Produk</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.totalLinkedProducts)}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="rounded-xl border bg-card p-4 shadow-xs">
        <div
          className={
            isAdmin
              ? "grid gap-3 md:grid-cols-[minmax(0,1.6fr)_200px_auto]"
              : "grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]"
          }
        >
          <div className="space-y-1.5">
            <Label
              htmlFor="category-search"
              className="text-xs text-muted-foreground"
            >
              Cari kategori
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="category-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Nama kategori atau deskripsi (mis. Bread, Pastry)..."
                className="pl-9"
              />
            </div>
          </div>

          {isAdmin ? (
            <div className="space-y-1.5">
              <Label
                htmlFor="category-status-filter"
                className="text-xs text-muted-foreground"
              >
                Status
              </Label>
              <Select
                id="category-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as "" | "true" | "false");
                  setPage(1);
                }}
              >
                <option value="">Semua status</option>
                <option value="true">Aktif</option>
                <option value="false">Nonaktif</option>
              </Select>
            </div>
          ) : null}

          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              className="w-full md:w-auto"
              onClick={() => {
                setSearch("");
                setStatusFilter("");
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

      {/* Error State */}
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat kategori</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Content */}
      {loading && categories.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
      ) : categories.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
            <Tags className="size-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-semibold">
            {hasFilters
              ? "Tidak ada kategori yang cocok"
              : "Belum ada kategori produk"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted-foreground">
            {hasFilters
              ? "Ubah kata kunci pencarian atau reset filter untuk melihat seluruh kategori."
              : isAdmin
                ? "Tambahkan kategori seperti Bread, Cake, Pastry, Cookies, Donuts, atau Drinks untuk mulai menyusun katalog."
                : "Belum ada kategori aktif yang tersedia saat ini."}
          </p>
          {isAdmin && !hasFilters ? (
            <Button
              type="button"
              size="sm"
              className="mt-4"
              onClick={openCreateDialog}
            >
              <Plus aria-hidden="true" />
              Tambah Kategori Pertama
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop & Tablet Table */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-xs md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Nama Kategori</TableHead>
                  <TableHead>Deskripsi</TableHead>
                  <TableHead className="text-center">Jumlah Produk</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Diperbarui</TableHead>
                  {isAdmin ? (
                    <TableHead className="pr-5 text-right">Aksi</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="pl-5">
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground">
                          {item.name}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          /{item.slug}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-sm">
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {item.description ?? "—"}
                      </p>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="secondary" className="tabular-nums">
                        {formatNumber(item.productCount)} produk
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {item.isActive ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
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
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateOnly(item.updatedAt)}
                    </TableCell>
                    {isAdmin ? (
                      <TableCell className="pr-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={() => openEditDialog(item)}
                            title="Edit kategori"
                            aria-label={`Edit ${item.name}`}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            disabled={togglingId === item.id}
                            onClick={() => handleToggleStatus(item)}
                            title={
                              item.isActive
                                ? "Nonaktifkan kategori"
                                : "Aktifkan kategori"
                            }
                            aria-label={
                              item.isActive
                                ? `Nonaktifkan ${item.name}`
                                : `Aktifkan ${item.name}`
                            }
                          >
                            {togglingId === item.id ? (
                              <LoaderCircle
                                className="size-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Power className="size-3.5" aria-hidden="true" />
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 text-destructive hover:text-destructive"
                            onClick={() => {
                              setDeleteTarget(item);
                              setDeleteError(null);
                              setDeleteOpen(true);
                            }}
                            title="Hapus kategori"
                            aria-label={`Hapus ${item.name}`}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {categories.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border bg-card p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {item.name}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                      {item.description ?? "Tanpa deskripsi"}
                    </p>
                  </div>
                  {item.isActive ? (
                    <Badge
                      variant="outline"
                      className="shrink-0 border-emerald-600/30 bg-emerald-500/10 text-emerald-700"
                    >
                      Aktif
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="shrink-0 text-muted-foreground"
                    >
                      Nonaktif
                    </Badge>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <span className="text-xs text-muted-foreground">
                    {formatNumber(item.productCount)} produk ·{" "}
                    {formatDateOnly(item.updatedAt)}
                  </span>
                  {isAdmin ? (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => openEditDialog(item)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={togglingId === item.id}
                        onClick={() => handleToggleStatus(item)}
                      >
                        {item.isActive ? "Nonaktifkan" : "Aktifkan"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs text-destructive"
                        onClick={() => {
                          setDeleteTarget(item);
                          setDeleteError(null);
                          setDeleteOpen(true);
                        }}
                      >
                        Hapus
                      </Button>
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 text-xs">
              <span className="text-muted-foreground">
                Halaman {meta.page} dari {meta.totalPages} ({meta.total}{" "}
                kategori)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(meta.totalPages, p + 1))
                  }
                >
                  Berikutnya
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {isAdmin ? (
        <>
          <CategoryFormDialog
            open={formOpen}
            onOpenChange={setFormOpen}
            initial={editing}
            submitting={formSubmitting}
            error={formError}
            onSubmit={handleFormSubmit}
          />

          <DeleteCategoryDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            category={deleteTarget}
            submitting={deleteSubmitting}
            error={deleteError}
            onConfirm={handleDeleteConfirm}
          />
        </>
      ) : null}
    </div>
  );
}
