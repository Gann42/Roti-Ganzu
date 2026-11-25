"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Croissant,
  Eye,
  Info,
  LoaderCircle,
  PauseCircle,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Wheat,
  X,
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
import { listProducts } from "@/features/products";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { ProductItem } from "@/types/product";
import type {
  CreateRecipePayload,
  RecipeListMeta,
  RecipeRecord,
  UpdateRecipePayload,
} from "@/types/recipe";

import {
  createRecipe,
  deleteRecipe,
  listRecipes,
  updateRecipe,
  updateRecipeStatus,
} from "../api/recipes-api";
import { DeleteRecipeDialog } from "./delete-recipe-dialog";
import { RecipeDetailDialog } from "./recipe-detail-dialog";
import { RecipeFormDialog } from "./recipe-form-dialog";

export function RecipesPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [statusFilter, setStatusFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);

  const [recipes, setRecipes] = useState<RecipeRecord[]>([]);
  const [allRecipeProductIds, setAllRecipeProductIds] = useState<string[]>([]);
  const [meta, setMeta] = useState<RecipeListMeta | null>(null);
  const [finishedGoods, setFinishedGoods] = useState<ProductItem[]>([]);
  const [rawMaterials, setRawMaterials] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(isAdmin);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RecipeRecord | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detailTarget, setDetailTarget] = useState<RecipeRecord | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<RecipeRecord | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [togglingId, setTogglingId] = useState<string | null>(null);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  // Muat opsi produk jadi, bahan baku aktif, dan daftar productId yang sudah memiliki resep
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    async function loadOptions() {
      try {
        const [fgRes, rmRes, allRecRes] = await Promise.all([
          listProducts({
            productType: "FINISHED_GOOD",
            page: 1,
            pageSize: 100,
          }),
          listProducts({
            productType: "RAW_MATERIAL",
            isActive: "true",
            page: 1,
            pageSize: 100,
          }),
          listRecipes({ page: 1, pageSize: 100 }),
        ]);

        if (!active) return;
        setFinishedGoods(fgRes.products);
        setRawMaterials(rmRes.products);
        setAllRecipeProductIds(allRecRes.recipes.map((r) => r.productId));
      } catch {
        // Error utama tetap ditampilkan di daftar resep
      }
    }

    void loadOptions();

    return () => {
      active = false;
    };
  }, [isAdmin, refreshKey]);

  useEffect(() => {
    if (!isAdmin) return;

    let active = true;

    async function load() {
      try {
        const result = await listRecipes({
          q: debouncedSearch,
          isActive: statusFilter,
          page,
          pageSize,
        });

        if (!active) return;
        setRecipes(result.recipes);
        setMeta(result.meta);
        setError(null);
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Gagal memuat daftar resep produk GANZU BAKERY.",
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
  }, [isAdmin, debouncedSearch, statusFilter, page, pageSize, refreshKey]);

  const hasFilters = Boolean(search || statusFilter);

  const summary = useMemo(
    () =>
      meta?.summary ?? {
        totalRecipes: recipes.length,
        activeRecipes: recipes.filter((r) => r.isActive).length,
        inactiveRecipes: recipes.filter((r) => !r.isActive).length,
        finishedGoodsWithoutRecipe: 0,
      },
    [meta, recipes],
  );

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <Alert variant="destructive">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>Akses Dibatasi Khusus Admin</AlertTitle>
          <AlertDescription>
            Halaman Manajemen Resep Produk &amp; Estimasi HPP hanya dapat
            diakses oleh akun <strong>Admin</strong> GANZU BAKERY.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  function openCreateDialog() {
    setEditing(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(recipe: RecipeRecord) {
    setEditing(recipe);
    setFormError(null);
    setFormOpen(true);
  }

  function openDetailDialog(recipe: RecipeRecord) {
    setDetailTarget(recipe);
    setDetailOpen(true);
  }

  async function handleFormSubmit(
    payload: CreateRecipePayload | UpdateRecipePayload,
    recipeId?: string,
  ) {
    setFormSubmitting(true);
    setFormError(null);

    try {
      if (recipeId) {
        const updated = await updateRecipe(
          recipeId,
          payload as UpdateRecipePayload,
        );
        toast({
          variant: "success",
          title: "Resep diperbarui",
          description: `Resep "${updated.name}" berhasil diperbarui ke v${updated.version}.`,
        });
      } else {
        const created = await createRecipe(payload as CreateRecipePayload);
        setPage(1);
        toast({
          variant: "success",
          title: "Resep ditambahkan",
          description: `Resep ${created.code} "${created.name}" berhasil dibuat.`,
        });
      }
      setFormOpen(false);
      refresh();
    } catch (submitError) {
      const message = getApiErrorMessage(
        submitError,
        "Gagal menyimpan resep produk.",
      );
      setFormError(message);
      toast({
        variant: "error",
        title: "Gagal menyimpan resep",
        description: message,
      });
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleToggleStatus(recipe: RecipeRecord) {
    setTogglingId(recipe.id);
    try {
      const nextActive = !recipe.isActive;
      await updateRecipeStatus(recipe.id, nextActive);
      toast({
        variant: "success",
        title: nextActive ? "Resep diaktifkan" : "Resep dinonaktifkan",
        description: `Resep "${recipe.name}" kini berstatus ${nextActive ? "Aktif" : "Nonaktif"}.`,
      });
      refresh();
    } catch (toggleError) {
      toast({
        variant: "error",
        title: "Gagal mengubah status resep",
        description: getApiErrorMessage(
          toggleError,
          "Status resep tidak dapat diubah.",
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
      await deleteRecipe(id);
      setDeleteOpen(false);
      setDeleteTarget(null);
      if (recipes.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        refresh();
      }
      toast({
        variant: "success",
        title: "Resep dihapus",
        description: "Resep produk berhasil dihapus.",
      });
    } catch (err) {
      const message = getApiErrorMessage(err, "Gagal menghapus resep.");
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            GANZU BAKERY · Resep &amp; Komposisi
          </p>
          <h2 className="mt-1 font-serif text-2xl font-bold tracking-tight sm:text-3xl">
            Resep Produk
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Kelola komposisi bahan baku untuk setiap produk jadi, pantau
            kesiapan stok, dan hitung estimasi HPP per batch maupun per unit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <Button
            variant="outline"
            size="sm"
            className="whitespace-nowrap"
            asChild
          >
            <Link href="/dashboard/products">
              <Wheat aria-hidden="true" />
              Kelola Bahan Baku
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="whitespace-nowrap"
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
          <Button
            type="button"
            size="sm"
            className="whitespace-nowrap"
            onClick={openCreateDialog}
          >
            <Plus aria-hidden="true" />
            Buat Resep
          </Button>
        </div>
      </header>

      {meta?.bakeryDatabaseReady === false ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertTitle>Database GANZU BAKERY Belum Terhubung</AlertTitle>
          <AlertDescription>
            Pastikan database GANZU BAKERY telah aktif dan migration Stage 8
            telah diterapkan.
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Summary KPI Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ChefHat className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Total Resep</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.totalRecipes)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Resep Aktif</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.activeRecipes)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
            <PauseCircle className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Resep Nonaktif</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.inactiveRecipes)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
            <Croissant className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">
              Produk Tanpa Resep
            </p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.finishedGoodsWithoutRecipe)}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="rounded-xl border bg-card p-4 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-6">
            <Label
              htmlFor="recipe-search"
              className="text-xs text-muted-foreground"
            >
              Cari resep
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="recipe-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Nama resep, kode RCP, atau nama/SKU produk jadi..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5 lg:col-span-3">
            <Label
              htmlFor="recipe-status-filter"
              className="text-xs text-muted-foreground"
            >
              Status resep
            </Label>
            <Select
              id="recipe-status-filter"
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

          <div className="flex items-end lg:col-span-3 lg:justify-end">
            <Button
              type="button"
              variant="outline"
              className="w-full lg:w-auto"
              onClick={() => {
                setSearch("");
                setStatusFilter("");
                setPage(1);
              }}
              disabled={!hasFilters}
            >
              <X aria-hidden="true" />
              Reset Filter
            </Button>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat resep</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Content */}
      {loading && recipes.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : recipes.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
            <ChefHat className="size-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-semibold">
            {hasFilters ? "Tidak ada resep yang cocok" : "Belum ada resep produk"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted-foreground">
            {hasFilters
              ? "Ubah kata kunci pencarian atau reset filter untuk menampilkan seluruh resep."
              : "Mulai buat resep untuk produk jadi GANZU BAKERY agar komposisi bahan baku dan estimasi HPP tercatat rapi."}
          </p>
          {!hasFilters ? (
            <Button
              type="button"
              size="sm"
              className="mt-4"
              onClick={openCreateDialog}
            >
              <Plus aria-hidden="true" />
              Buat Resep Pertama
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-xs lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Resep &amp; Produk Jadi</TableHead>
                  <TableHead className="text-center">Hasil / Batch</TableHead>
                  <TableHead className="text-center">Komposisi</TableHead>
                  <TableHead className="text-right">
                    Estimasi HPP / Unit
                  </TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-5 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recipes.map((recipe) => (
                  <TableRow key={recipe.id}>
                    <TableCell className="pl-5">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground">
                            {recipe.name}
                          </span>
                          <Badge
                            variant="outline"
                            className="border-primary/30 bg-primary/10 text-[10px] text-primary"
                          >
                            v{recipe.version}
                          </Badge>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="font-mono">{recipe.code}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-medium text-foreground/85">
                            <Croissant
                              className="size-3 text-primary"
                              aria-hidden="true"
                            />
                            {recipe.product.name}
                          </span>
                          <span className="font-mono">
                            ({recipe.product.sku})
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="text-center tabular-nums">
                      <span className="font-semibold text-foreground">
                        {formatNumber(recipe.yieldQuantity)}{" "}
                        {recipe.product.unit}
                      </span>
                      <span className="block text-[10px] text-muted-foreground">
                        Jual: {formatCurrency(recipe.product.sellingPrice)}
                      </span>
                    </TableCell>

                    <TableCell className="text-center">
                      <div className="flex flex-col items-center gap-0.5">
                        <Badge
                          variant="outline"
                          className="gap-1 border-amber-700/35 bg-amber-500/15 text-amber-900 dark:text-amber-300"
                        >
                          <Wheat className="size-3" aria-hidden="true" />
                          {recipe.itemsCount} bahan
                        </Badge>
                        <span className="text-[10px] text-muted-foreground tabular-nums">
                          Stok cukup {formatNumber(recipe.maxProducibleBatches)}{" "}
                          batch
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="text-right tabular-nums">
                      {recipe.costCoverage === "UNAVAILABLE" ? (
                        <div className="flex flex-col items-end gap-0.5">
                          <Badge
                            variant="outline"
                            className="border-amber-600/35 bg-amber-500/15 text-[10px] text-amber-900 dark:text-amber-300"
                          >
                            Harga bahan belum tersedia
                          </Badge>
                          <span className="text-[10px] text-muted-foreground">
                            Isi modal / terima pembelian
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="font-semibold text-primary">
                            {formatCurrency(recipe.estimatedUnitHpp)}
                          </div>
                          <div className="text-[10px] text-muted-foreground">
                            Batch: {formatCurrency(recipe.estimatedBatchCost)} ·{" "}
                            <span
                              className={
                                recipe.estimatedMarginPerUnit >= 0
                                  ? "text-emerald-700 dark:text-emerald-300"
                                  : "text-destructive"
                              }
                            >
                              Margin {recipe.estimatedMarginPercent}%
                            </span>
                          </div>
                          {recipe.costCoverage === "PARTIAL" ? (
                            <span className="mt-0.5 inline-block text-[10px] font-medium text-amber-800 dark:text-amber-300">
                              Parsial ({recipe.missingCostItemsCount ?? 0} bahan
                              tanpa harga)
                            </span>
                          ) : null}
                        </>
                      )}
                    </TableCell>

                    <TableCell>
                      {recipe.isActive ? (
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

                    <TableCell className="pr-5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={() => openDetailDialog(recipe)}
                          title="Lihat Detail Resep"
                          aria-label={`Lihat detail ${recipe.name}`}
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={() => openEditDialog(recipe)}
                          title="Edit Resep"
                          aria-label={`Edit ${recipe.name}`}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          disabled={togglingId === recipe.id}
                          onClick={() => handleToggleStatus(recipe)}
                          title={
                            recipe.isActive
                              ? "Nonaktifkan resep"
                              : "Aktifkan resep"
                          }
                          aria-label={
                            recipe.isActive
                              ? `Nonaktifkan ${recipe.name}`
                              : `Aktifkan ${recipe.name}`
                          }
                        >
                          {togglingId === recipe.id ? (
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
                            setDeleteTarget(recipe);
                            setDeleteError(null);
                            setDeleteOpen(true);
                          }}
                          title="Hapus Resep"
                          aria-label={`Hapus ${recipe.name}`}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Tablet & Mobile Cards */}
          <div className="grid gap-3 md:grid-cols-2 lg:hidden">
            {recipes.map((recipe) => (
              <div
                key={recipe.id}
                className="rounded-xl border bg-card p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-semibold text-foreground">
                        {recipe.name}
                      </p>
                      <Badge
                        variant="outline"
                        className="border-primary/30 bg-primary/10 text-[10px] text-primary"
                      >
                        v{recipe.version}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      {recipe.code} · {recipe.product.name}
                    </p>
                  </div>
                  {recipe.isActive ? (
                    <Badge
                      variant="outline"
                      className="border-emerald-600/30 bg-emerald-500/10 text-emerald-700"
                    >
                      Aktif
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-muted-foreground">
                      Nonaktif
                    </Badge>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-secondary/35 p-2.5 text-xs tabular-nums">
                  <div>
                    <span className="text-[10px] text-muted-foreground">
                      Hasil / Batch
                    </span>
                    <p className="font-semibold">
                      {formatNumber(recipe.yieldQuantity)} {recipe.product.unit}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground">
                      Estimasi HPP / Unit
                    </span>
                    {recipe.costCoverage === "UNAVAILABLE" ? (
                      <p className="font-medium text-amber-800 dark:text-amber-300">
                        Harga belum tersedia
                      </p>
                    ) : (
                      <>
                        <p className="font-semibold text-primary">
                          {formatCurrency(recipe.estimatedUnitHpp)}
                        </p>
                        {recipe.costCoverage === "PARTIAL" ? (
                          <span className="text-[10px] text-amber-800 dark:text-amber-300">
                            Parsial ({recipe.missingCostItemsCount ?? 0} bahan
                            tanpa harga)
                          </span>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <span className="text-xs text-muted-foreground">
                    {recipe.itemsCount} bahan · cukup{" "}
                    {formatNumber(recipe.maxProducibleBatches)} batch
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => openDetailDialog(recipe)}
                    >
                      Detail
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => openEditDialog(recipe)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs text-destructive"
                      onClick={() => {
                        setDeleteTarget(recipe);
                        setDeleteError(null);
                        setDeleteOpen(true);
                      }}
                    >
                      Hapus
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 text-xs">
              <span className="text-muted-foreground">
                Halaman {meta.page} dari {meta.totalPages} ({meta.total} resep)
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

      <RecipeFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        initial={editing}
        finishedGoods={finishedGoods}
        rawMaterials={rawMaterials}
        existingRecipeProductIds={allRecipeProductIds}
        submitting={formSubmitting}
        error={formError}
        onSubmit={handleFormSubmit}
      />

      <RecipeDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        recipe={detailTarget}
        onEdit={openEditDialog}
      />

      <DeleteRecipeDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        recipe={deleteTarget}
        submitting={deleteSubmitting}
        error={deleteError}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
