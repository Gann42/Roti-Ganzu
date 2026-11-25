"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Croissant,
  Eye,
  Flame,
  Info,
  Layers,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Wallet,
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
import { listRecipes } from "@/features/recipes";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import type { ProductItem } from "@/types/product";
import type {
  CreateProductionPayload,
  ProductionListMeta,
  ProductionRecord,
} from "@/types/production";
import type { RecipeRecord } from "@/types/recipe";

import { createProduction, listProductions } from "../api/productions-api";
import { ProductionDetailDialog } from "./production-detail-dialog";
import { ProductionFormDialog } from "./production-form-dialog";

export function ProductionsPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [productFilter, setProductFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);

  const [productions, setProductions] = useState<ProductionRecord[]>([]);
  const [meta, setMeta] = useState<ProductionListMeta | null>(null);
  const [finishedGoods, setFinishedGoods] = useState<ProductItem[]>([]);
  const [recipes, setRecipes] = useState<RecipeRecord[]>([]);
  const [loading, setLoading] = useState(isAdmin);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detailTarget, setDetailTarget] = useState<ProductionRecord | null>(
    null,
  );
  const [detailOpen, setDetailOpen] = useState(false);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    async function loadOptions() {
      try {
        const [fgRes, recRes] = await Promise.all([
          listProducts({
            productType: "FINISHED_GOOD",
            page: 1,
            pageSize: 100,
          }),
          listRecipes({ page: 1, pageSize: 100 }),
        ]);

        if (!active) return;
        setFinishedGoods(fgRes.products);
        setRecipes(recRes.recipes);
      } catch {
        // Error utama ditampilkan di daftar produksi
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
        const result = await listProductions({
          q: debouncedSearch,
          productId: productFilter || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          page,
          pageSize,
        });

        if (!active) return;
        setProductions(result.productions);
        setMeta(result.meta);
        setError(null);
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Gagal memuat riwayat produksi GANZU BAKERY.",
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
  }, [
    isAdmin,
    debouncedSearch,
    productFilter,
    startDate,
    endDate,
    page,
    pageSize,
    refreshKey,
  ]);

  const hasFilters = Boolean(search || productFilter || startDate || endDate);

  const summary = useMemo(
    () =>
      meta?.summary ?? {
        totalProductions: productions.length,
        totalBatches: 0,
        totalUnitsProduced: 0,
        totalProductionCost: 0,
      },
    [meta, productions.length],
  );

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <Alert variant="destructive">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>Akses Dibatasi Khusus Admin</AlertTitle>
          <AlertDescription>
            Halaman Pencatatan &amp; Riwayat Produksi hanya dapat diakses oleh
            akun <strong>Admin</strong> GANZU BAKERY. Kasir tetap dapat melihat
            ketersediaan stok produk jadi di POS dan Inventaris.
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  function openCreateDialog() {
    setFormError(null);
    setFormOpen(true);
  }

  function openDetailDialog(record: ProductionRecord) {
    setDetailTarget(record);
    setDetailOpen(true);
  }

  async function handleCreateSubmit(payload: CreateProductionPayload) {
    setFormSubmitting(true);
    setFormError(null);

    try {
      const { production, replayed } = await createProduction(payload);
      setFormOpen(false);
      setPage(1);
      refresh();
      toast({
        variant: "success",
        title: replayed ? "Produksi sudah tercatat" : "Produksi berhasil dicatat",
        description: `${production.productionNumber} · ${formatNumber(production.producedQuantity)} ${production.productUnit} ${production.productName} (HPP ${formatCurrency(production.unitProductionCost)}/${production.productUnit}).`,
      });
    } catch (submitError) {
      const message = getApiErrorMessage(
        submitError,
        "Gagal mencatat transaksi produksi.",
      );
      setFormError(message);
      toast({
        variant: "error",
        title: "Produksi ditolak",
        description: message,
      });
    } finally {
      setFormSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            GANZU BAKERY · Dapur &amp; Produksi
          </p>
          <h2 className="mt-1 font-serif text-2xl font-bold tracking-tight sm:text-3xl">
            Produksi Bakery
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Catat batch produksi produk jadi, kurangi stok bahan baku sesuai
            resep aktif secara otomatis, dan simpan snapshot HPP produksi yang
            permanen.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
          <Button
            variant="outline"
            size="sm"
            className="whitespace-nowrap"
            asChild
          >
            <Link href="/dashboard/recipes">
              <ChefHat aria-hidden="true" />
              Kelola Resep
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
            Catat Produksi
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
            <Flame className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Total Produksi</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.totalProductions)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
            <Layers className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Total Batch</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.totalBatches)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <Croissant className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Unit Diproduksi</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.totalUnitsProduced)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-primary">
            <Wallet className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">
              Total Biaya Bahan
            </p>
            <p className="truncate text-lg font-semibold leading-tight tabular-nums">
              {formatCurrency(summary.totalProductionCost)}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Bar (Spacious 2-row responsive grid, zero clipping) */}
      <div className="rounded-xl border bg-card p-4 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-6">
            <Label
              htmlFor="production-search"
              className="text-xs text-muted-foreground"
            >
              Cari riwayat produksi
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="production-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Nomor PRD, nama produk jadi, SKU, atau nama resep..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5 sm:col-span-2 lg:col-span-6">
            <Label
              htmlFor="production-product-filter"
              className="text-xs text-muted-foreground"
            >
              Produk jadi
            </Label>
            <Select
              id="production-product-filter"
              value={productFilter}
              onChange={(e) => {
                setProductFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua produk jadi</option>
              {finishedGoods.map((prod) => (
                <option key={prod.id} value={prod.id}>
                  {prod.name} ({prod.sku})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5 lg:col-span-4">
            <Label
              htmlFor="production-start-date"
              className="text-xs text-muted-foreground"
            >
              Tanggal mulai
            </Label>
            <Input
              id="production-start-date"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="space-y-1.5 lg:col-span-4">
            <Label
              htmlFor="production-end-date"
              className="text-xs text-muted-foreground"
            >
              Tanggal akhir
            </Label>
            <Input
              id="production-end-date"
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="flex items-end sm:col-span-2 lg:col-span-4 lg:justify-end">
            <Button
              type="button"
              variant="outline"
              className="w-full lg:w-auto"
              onClick={() => {
                setSearch("");
                setProductFilter("");
                setStartDate("");
                setEndDate("");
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
          <AlertTitle>Gagal memuat riwayat produksi</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Content */}
      {loading && productions.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : productions.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
            <Flame className="size-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-semibold">
            {hasFilters
              ? "Tidak ada riwayat produksi yang cocok"
              : "Belum ada transaksi produksi"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted-foreground">
            {hasFilters
              ? "Ubah filter tanggal atau kata kunci untuk menampilkan seluruh riwayat produksi."
              : "Mulai catat batch produksi pertama untuk mengurangi stok bahan baku secara otomatis dan menambah stok produk jadi."}
          </p>
          {!hasFilters ? (
            <Button
              type="button"
              size="sm"
              className="mt-4"
              onClick={openCreateDialog}
            >
              <Plus aria-hidden="true" />
              Catat Produksi Pertama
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
                  <TableHead className="pl-5">Nomor &amp; Produk Jadi</TableHead>
                  <TableHead>Resep Snapshot</TableHead>
                  <TableHead className="text-center">Hasil Produksi</TableHead>
                  <TableHead className="text-right">Total Biaya &amp; HPP</TableHead>
                  <TableHead>Waktu &amp; Pelaku</TableHead>
                  <TableHead className="pr-5 text-right">Detail</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {productions.map((rec) => (
                  <TableRow key={rec.id}>
                    <TableCell className="pl-5">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-primary">
                          {rec.productionNumber}
                        </p>
                        <p className="mt-0.5 font-medium text-foreground">
                          {rec.productName}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {rec.productSku}
                        </p>
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-medium text-foreground">
                            {rec.recipeNameSnapshot}
                          </span>
                          <Badge
                            variant="outline"
                            className="border-primary/30 bg-primary/10 text-[10px] text-primary"
                          >
                            v{rec.recipeVersion}
                          </Badge>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                          <Wheat
                            className="size-3 text-amber-700"
                            aria-hidden="true"
                          />
                          {rec.ingredientsCount} bahan baku
                        </span>
                      </div>
                    </TableCell>

                    <TableCell className="text-center tabular-nums">
                      <span className="font-semibold text-foreground">
                        {formatNumber(rec.producedQuantity)} {rec.productUnit}
                      </span>
                      <span className="block text-[10px] text-muted-foreground">
                        {formatNumber(rec.batchCount)} batch ×{" "}
                        {formatNumber(rec.yieldPerBatch)}
                      </span>
                      {rec.addToFinishedStock ? (
                        <Badge
                          variant="outline"
                          className="mt-0.5 border-emerald-600/30 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                        >
                          +Stok Jadi
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="mt-0.5 text-[10px] text-muted-foreground"
                        >
                          Tanpa +Stok
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell className="text-right tabular-nums">
                      <p className="font-semibold text-foreground">
                        {formatCurrency(rec.totalIngredientCost)}
                      </p>
                      <p className="text-[11px] text-primary">
                        HPP: {formatCurrency(rec.unitProductionCost)}/
                        {rec.productUnit}
                      </p>
                    </TableCell>

                    <TableCell>
                      <p className="text-xs text-foreground">
                        {formatDateTime(rec.producedAt)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {rec.creator.name}
                      </p>
                    </TableCell>

                    <TableCell className="pr-5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        onClick={() => openDetailDialog(rec)}
                        title="Lihat Detail Produksi"
                        aria-label={`Lihat detail ${rec.productionNumber}`}
                      >
                        <Eye className="size-4" aria-hidden="true" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Tablet & Mobile Cards */}
          <div className="grid gap-3 md:grid-cols-2 lg:hidden">
            {productions.map((rec) => (
              <div
                key={rec.id}
                className="rounded-xl border bg-card p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-primary">
                      {rec.productionNumber}
                    </p>
                    <p className="mt-0.5 font-semibold text-foreground">
                      {rec.productName}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {rec.recipeNameSnapshot} · v{rec.recipeVersion}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      rec.addToFinishedStock
                        ? "border-emerald-600/30 bg-emerald-500/10 text-[10px] text-emerald-700"
                        : "text-[10px] text-muted-foreground"
                    }
                  >
                    {rec.addToFinishedStock ? "+Stok Jadi" : "Tanpa +Stok"}
                  </Badge>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-secondary/35 p-2.5 text-xs tabular-nums">
                  <div>
                    <span className="text-[10px] text-muted-foreground">
                      Hasil Produksi
                    </span>
                    <p className="font-semibold">
                      {formatNumber(rec.producedQuantity)} {rec.productUnit}
                    </p>
                    <span className="text-[10px] text-muted-foreground">
                      {formatNumber(rec.batchCount)} batch
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-muted-foreground">
                      Total Biaya / HPP
                    </span>
                    <p className="font-semibold text-foreground">
                      {formatCurrency(rec.totalIngredientCost)}
                    </p>
                    <span className="text-[10px] text-primary">
                      {formatCurrency(rec.unitProductionCost)}/{rec.productUnit}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs">
                  <span className="text-muted-foreground">
                    {formatDateTime(rec.producedAt)} · {rec.creator.name}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-xs"
                    onClick={() => openDetailDialog(rec)}
                  >
                    <Eye className="size-3.5" aria-hidden="true" />
                    Detail
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 text-xs">
              <span className="text-muted-foreground">
                Halaman {meta.page} dari {meta.totalPages} ({meta.total}{" "}
                produksi)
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

      <ProductionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        finishedGoods={finishedGoods}
        recipes={recipes}
        submitting={formSubmitting}
        error={formError}
        onSubmit={handleCreateSubmit}
      />

      <ProductionDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        production={detailTarget}
      />
    </div>
  );
}
