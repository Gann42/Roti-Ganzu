"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowRight,
  ArrowUpCircle,
  Boxes,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  History,
  Info,
  LoaderCircle,
  PackageX,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FilterPanel } from "@/components/shared/filter-panel";
import { PageHeader } from "@/components/shared/page-header";
import { ProductImage } from "@/components/shared/product-image";
import { StatCard } from "@/components/shared/stat-card";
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
import { listCategories } from "@/features/categories";
import { listSuppliers } from "@/features/suppliers";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { CategoryItem } from "@/types/category";
import type {
  InventoryOverviewMeta,
  InventoryProductItem,
  InventoryStockFilter,
  ManualStockAction,
  StockAdjustmentPayload,
  StockInPayload,
  StockMovementItem,
  StockMovementsMeta,
  StockMovementType,
  StockOutPayload,
  StockWastePayload,
} from "@/types/inventory";
import type { SupplierItem } from "@/types/supplier";

import {
  createStockAdjustment,
  createStockIn,
  createStockOut,
  createStockWaste,
  getInventoryOverview,
  listStockMovements,
  updateProductMinStock,
} from "../api/inventory-api";
import { MinStockDialog } from "./min-stock-dialog";
import { StockMovementDialog } from "./stock-movement-dialog";

type ActiveTab = "stocks" | "movements";

const movementBadgeConfig: Record<
  StockMovementType,
  { label: string; className: string }
> = {
  IN: {
    label: "Stok Masuk",
    className: "border-success/20 bg-success/10 text-success",
  },
  OUT: {
    label: "Stok Keluar",
    className: "border-warning/25 bg-warning/10 text-[#96651f]",
  },
  ADJUSTMENT: {
    label: "Penyesuaian",
    className: "border-primary/25 bg-primary/[0.06] text-primary",
  },
  WASTE: {
    label: "Waste / Basi",
    className: "border-danger/20 bg-danger/10 text-danger",
  },
  VOID_RETURN: {
    label: "Retur Void",
    className: "border-border bg-muted text-muted-foreground",
  },
};

function ProductAvatar({
  imageUrl,
  name,
  categoryName,
}: {
  imageUrl: string | null;
  name: string;
  categoryName?: string | null;
}) {
  return (
    <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-secondary/50">
      <ProductImage
        imageUrl={imageUrl}
        name={name}
        categoryName={categoryName}
        variant="thumb"
      />
    </div>
  );
}

function StockIndicator({ item }: { item: InventoryProductItem }) {
  const ratio =
    item.minStock > 0
      ? Math.min(100, Math.round((item.stock / (item.minStock * 2)) * 100))
      : item.stock > 0
        ? 100
        : 0;

  const barColor =
    item.stockState === "OUT"
      ? "bg-danger"
      : item.stockState === "LOW"
        ? "bg-warning"
        : "bg-success";

  return (
    <div className="flex min-w-28 flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
        <span className="font-semibold text-foreground">
          {formatNumber(item.stock)} {item.unit}
        </span>
        {item.stockState === "OUT" ? (
          <Badge variant="danger" className="px-1.5 py-0 text-[10px]">
            Habis
          </Badge>
        ) : item.stockState === "LOW" ? (
          <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
            Menipis
          </Badge>
        ) : (
          <Badge variant="success" className="px-1.5 py-0 text-[10px]">
            Aman
          </Badge>
        )}
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${Math.max(item.stock > 0 ? 8 : 0, ratio)}%` }}
        />
      </div>
    </div>
  );
}

export function InventoryPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [activeTab, setActiveTab] = useState<ActiveTab>("stocks");

  // State Tab 1: Stok Produk
  const [stockSearch, setStockSearch] = useState("");
  const debouncedStockSearch = useDebouncedValue(stockSearch);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [stockFilter, setStockFilter] = useState<InventoryStockFilter>("all");
  const [alertOnly, setAlertOnly] = useState(false);
  const [stockPage, setStockPage] = useState(1);

  const [products, setProducts] = useState<InventoryProductItem[]>([]);
  const [allProductsForSelect, setAllProductsForSelect] = useState<
    InventoryProductItem[]
  >([]);
  const [alerts, setAlerts] = useState<InventoryProductItem[]>([]);
  const [overviewMeta, setOverviewMeta] =
    useState<InventoryOverviewMeta | null>(null);
  const [loadingStocks, setLoadingStocks] = useState(true);
  const [stockError, setStockError] = useState<string | null>(null);

  // State Tab 2: Riwayat Mutasi Stok
  const [movSearch, setMovSearch] = useState("");
  const debouncedMovSearch = useDebouncedValue(movSearch);
  const [movProductFilter, setMovProductFilter] = useState("");
  const [movTypeFilter, setMovTypeFilter] = useState<StockMovementType | "">(
    "",
  );
  const [movStartDate, setMovStartDate] = useState("");
  const [movEndDate, setMovEndDate] = useState("");
  const [movPage, setMovPage] = useState(1);

  const [movements, setMovements] = useState<StockMovementItem[]>([]);
  const [movementsMeta, setMovementsMeta] =
    useState<StockMovementsMeta | null>(null);
  const [loadingMovements, setLoadingMovements] = useState(true);
  const [movementsError, setMovementsError] = useState<string | null>(null);

  // Opsi dropdown
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  // Dialog Mutasi Stok
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<ManualStockAction>("IN");
  const [dialogProductId, setDialogProductId] = useState<string | null>(null);
  const [dialogSubmitting, setDialogSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  // Dialog Minimum Stok
  const [minStockOpen, setMinStockOpen] = useState(false);
  const [minStockTarget, setMinStockTarget] =
    useState<InventoryProductItem | null>(null);
  const [minStockSubmitting, setMinStockSubmitting] = useState(false);
  const [minStockError, setMinStockError] = useState<string | null>(null);

  const refreshAll = useCallback(() => setRefreshKey((k) => k + 1), []);

  // Muat opsi kategori, supplier (Admin), dan daftar penuh produk untuk dropdown form & filter.
  useEffect(() => {
    let active = true;

    async function loadReferenceOptions() {
      try {
        const [catRes, allProdRes] = await Promise.all([
          listCategories({ page: 1, pageSize: 100 }),
          getInventoryOverview({ page: 1, pageSize: 100 }),
        ]);
        if (!active) return;
        setCategories(catRes.categories);
        setAllProductsForSelect(allProdRes.products);
      } catch {
        // Error utama ditangani di loader masing-masing tab.
      }

      if (isAdmin) {
        try {
          const supRes = await listSuppliers({ page: 1, pageSize: 100 });
          if (active) setSuppliers(supRes.suppliers);
        } catch {
          // Opsional
        }
      }
    }

    void loadReferenceOptions();

    return () => {
      active = false;
    };
  }, [isAdmin, refreshKey]);

  // Loader Tab 1: Overview & Daftar Stok
  useEffect(() => {
    let active = true;

    async function loadStocks() {
      try {
        const result = await getInventoryOverview({
          q: debouncedStockSearch,
          categoryId: categoryFilter || undefined,
          alertOnly,
          stockStatus: alertOnly ? "all" : stockFilter,
          page: stockPage,
          pageSize: 10,
        });

        if (!active) return;
        setProducts(result.products);
        setAlerts(result.alerts);
        setOverviewMeta(result.meta);
        setStockError(null);
      } catch (err) {
        if (!active) return;
        setStockError(
          getApiErrorMessage(err, "Gagal memuat data stok produk GANZU BAKERY."),
        );
      } finally {
        if (active) setLoadingStocks(false);
      }
    }

    void loadStocks();

    return () => {
      active = false;
    };
  }, [
    debouncedStockSearch,
    categoryFilter,
    alertOnly,
    stockFilter,
    stockPage,
    refreshKey,
  ]);

  // Loader Tab 2: Riwayat Mutasi Stok
  useEffect(() => {
    let active = true;

    async function loadMovements() {
      try {
        const result = await listStockMovements({
          q: debouncedMovSearch,
          productId: movProductFilter || undefined,
          type: movTypeFilter || undefined,
          startDate: movStartDate || undefined,
          endDate: movEndDate || undefined,
          page: movPage,
          pageSize: 15,
        });

        if (!active) return;
        setMovements(result.movements);
        setMovementsMeta(result.meta);
        setMovementsError(null);
      } catch (err) {
        if (!active) return;
        setMovementsError(
          getApiErrorMessage(err, "Gagal memuat riwayat mutasi stok."),
        );
      } finally {
        if (active) setLoadingMovements(false);
      }
    }

    void loadMovements();

    return () => {
      active = false;
    };
  }, [
    debouncedMovSearch,
    movProductFilter,
    movTypeFilter,
    movStartDate,
    movEndDate,
    movPage,
    refreshKey,
  ]);

  function openActionDialog(mode: ManualStockAction, productId?: string) {
    setDialogMode(mode);
    setDialogProductId(productId ?? null);
    setDialogError(null);
    setDialogOpen(true);
  }

  function openMinStockDialog(product: InventoryProductItem) {
    setMinStockTarget(product);
    setMinStockError(null);
    setMinStockOpen(true);
  }

  async function handleStockAction<T>(
    executor: (payload: T) => Promise<StockMovementItem>,
    payload: T,
    successTitle: string,
  ) {
    setDialogSubmitting(true);
    setDialogError(null);

    try {
      const created = await executor(payload);
      setDialogOpen(false);
      refreshAll();
      toast({
        variant: "success",
        title: successTitle,
        description: `${created.product.name}: ${formatNumber(created.stockBefore)} -> ${formatNumber(created.stockAfter)} ${created.product.unit}.`,
      });
    } catch (err) {
      const message = getApiErrorMessage(
        err,
        "Gagal menyimpan perubahan stok produk.",
      );
      setDialogError(message);
      toast({
        variant: "error",
        title: "Mutasi stok gagal",
        description: message,
      });
    } finally {
      setDialogSubmitting(false);
    }
  }

  async function handleMinStockSubmit(productId: string, minStock: number) {
    setMinStockSubmitting(true);
    setMinStockError(null);

    try {
      const updated = await updateProductMinStock(productId, minStock);
      setMinStockOpen(false);
      setMinStockTarget(null);
      refreshAll();
      toast({
        variant: "success",
        title: "Batas minimum diperbarui",
        description: `Minimum stok ${updated.name} diatur menjadi ${formatNumber(updated.minStock)} ${updated.unit}.`,
      });
    } catch (err) {
      const message = getApiErrorMessage(
        err,
        "Gagal memperbarui batas minimum stok.",
      );
      setMinStockError(message);
      toast({
        variant: "error",
        title: "Gagal memperbarui batas minimum",
        description: message,
      });
    } finally {
      setMinStockSubmitting(false);
    }
  }

  const summary = overviewMeta?.summary ?? {
    totalProducts: 0,
    totalStockUnits: 0,
    healthyProducts: 0,
    lowStockProducts: 0,
    outOfStockProducts: 0,
    movementsToday: 0,
  };

  const hasStockFilters = Boolean(
    stockSearch || categoryFilter || stockFilter !== "all" || alertOnly,
  );
  const hasMovFilters = Boolean(
    movSearch || movProductFilter || movTypeFilter || movStartDate || movEndDate,
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manajemen Stok & Mutasi"
        eyebrow="Inventaris"
        description={
          isAdmin
            ? "Catat stok masuk dari supplier, stok keluar, penyesuaian opname, produk waste/kedaluwarsa, serta pantau peringatan stok minimum secara real-time."
            : "Pantau ketersediaan stok harian, peringatan produk hampir habis, dan riwayat mutasi stok toko."
        }
        badge={
          !isAdmin ? (
            <Badge variant="muted">Mode Kasir · Baca Saja</Badge>
          ) : (
            <Badge variant="secondary">
              {formatNumber(summary.movementsToday)} mutasi hari ini
            </Badge>
          )
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refreshAll}
              disabled={loadingStocks && loadingMovements}
            >
              {loadingStocks && loadingMovements ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw aria-hidden="true" />
              )}
              Muat Ulang
            </Button>
            {isAdmin ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => openActionDialog("IN")}
                >
                  <ArrowDownCircle aria-hidden="true" />
                  Stok Masuk
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openActionDialog("OUT")}
                >
                  <ArrowUpCircle aria-hidden="true" />
                  Stok Keluar
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openActionDialog("ADJUSTMENT")}
                >
                  <SlidersHorizontal aria-hidden="true" />
                  Penyesuaian
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-danger/25 text-danger hover:bg-danger/[0.06] hover:text-danger"
                  onClick={() => openActionDialog("WASTE")}
                >
                  <Trash2 aria-hidden="true" />
                  Waste
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {/* Banner jika database Bakery belum dikonfigurasi */}
      {overviewMeta?.bakeryDatabaseReady === false ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertTitle>Database GANZU BAKERY Belum Terhubung</AlertTitle>
          <AlertDescription>
            <code>BAKERY_DATABASE_URL</code> belum diisi di{" "}
            <code>backend/.env</code>. Hubungkan database Bakery terlebih dahulu
            untuk mengelola stok dan mutasi.
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total Unit Stok"
          value={formatNumber(summary.totalStockUnits)}
          icon={Boxes}
          tone="brand"
        />
        <StatCard
          label="Produk Stok Aman"
          value={formatNumber(summary.healthyProducts)}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Stok Menipis"
          value={formatNumber(summary.lowStockProducts)}
          icon={AlertTriangle}
          tone="warning"
        />
        <StatCard
          label="Stok Habis"
          value={formatNumber(summary.outOfStockProducts)}
          icon={PackageX}
          tone="danger"
        />
      </section>

      {/* Peringatan Stok Minimum (Tampil menonjol jika ada produk <= minStock) */}
      {alerts.length > 0 ? (
        <section className="rounded-xl border border-warning/25 bg-warning/[0.07] p-4 shadow-[var(--shadow-card)]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-[#96651f]">
                <AlertTriangle className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Peringatan Stok Minimum ({formatNumber(alerts.length)} produk
                  perlu perhatian)
                </h3>
                <p className="text-xs text-muted-foreground">
                  Produk berikut berada pada atau di bawah batas minimum stok
                  toko.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit bg-card"
              onClick={() => {
                setActiveTab("stocks");
                setAlertOnly((prev) => !prev);
                setStockPage(1);
              }}
            >
              {alertOnly
                ? "Tampilkan Semua Produk"
                : "Filter Produk Menipis / Habis"}
            </Button>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {alerts.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    Sisa{" "}
                    <strong
                      className={
                        item.stock === 0
                          ? "text-danger"
                          : "text-[#96651f]"
                      }
                    >
                      {formatNumber(item.stock)} {item.unit}
                    </strong>{" "}
                    (Min. {formatNumber(item.minStock)})
                  </p>
                </div>
                {isAdmin ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 shrink-0 px-2.5 text-[11px]"
                    onClick={() => openActionDialog("IN", item.id)}
                  >
                    + Restok
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Tab Switcher */}
      <div className="inline-flex rounded-lg border border-border bg-card p-1 shadow-[var(--shadow-card)]">
        <button
          type="button"
          onClick={() => setActiveTab("stocks")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
            activeTab === "stocks"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Boxes className="size-4" aria-hidden="true" />
          Daftar &amp; Peringatan Stok
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("movements")}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
            activeTab === "movements"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <History className="size-4" aria-hidden="true" />
          Riwayat Mutasi Stok
        </button>
      </div>

      {/* TAB 1: DAFTAR & PERINGATAN STOK */}
      {activeTab === "stocks" ? (
        <div className="space-y-4">
          {/* Filter Bar */}
          <FilterPanel>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_190px_200px_auto]">
              <div className="space-y-1.5">
                <Label
                  htmlFor="inv-search"
                  className="text-xs text-muted-foreground"
                >
                  Cari produk
                </Label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="inv-search"
                    value={stockSearch}
                    onChange={(e) => {
                      setStockSearch(e.target.value);
                      setStockPage(1);
                    }}
                    placeholder="Nama produk, SKU, atau barcode..."
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="inv-category"
                  className="text-xs text-muted-foreground"
                >
                  Kategori
                </Label>
                <Select
                  id="inv-category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setStockPage(1);
                  }}
                >
                  <option value="">Semua kategori</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="inv-stock-state"
                  className="text-xs text-muted-foreground"
                >
                  Kondisi stok
                </Label>
                <Select
                  id="inv-stock-state"
                  value={alertOnly ? "alert" : stockFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "alert") {
                      setAlertOnly(true);
                      setStockFilter("all");
                    } else {
                      setAlertOnly(false);
                      setStockFilter(val as InventoryStockFilter);
                    }
                    setStockPage(1);
                  }}
                >
                  <option value="all">Semua kondisi</option>
                  <option value="alert">Perlu perhatian (Menipis &amp; Habis)</option>
                  <option value="low">Stok menipis</option>
                  <option value="out">Stok habis (0)</option>
                  <option value="healthy">Stok aman</option>
                </Select>
              </div>

              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full lg:w-auto"
                  disabled={!hasStockFilters}
                  onClick={() => {
                    setStockSearch("");
                    setCategoryFilter("");
                    setStockFilter("all");
                    setAlertOnly(false);
                    setStockPage(1);
                  }}
                >
                  <X aria-hidden="true" />
                  Reset
                </Button>
              </div>
            </div>
          </FilterPanel>

          {stockError ? (
            <ErrorState
              title="Gagal memuat daftar stok"
              description={stockError}
              onRetry={refreshAll}
            />
          ) : null}

          {loadingStocks && products.length === 0 ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              icon={Boxes}
              title={
                hasStockFilters
                  ? "Tidak ada produk yang cocok"
                  : "Belum ada data stok produk"
              }
              description={
                hasStockFilters
                  ? "Ubah kata kunci pencarian atau reset filter untuk melihat seluruh produk."
                  : "Tambahkan produk pada halaman Manajemen Produk untuk mulai memantau stok."
              }
            />
          ) : (
            <>
              {/* Desktop & Tablet Table */}
              <div className="hidden overflow-x-auto rounded-xl border border-border bg-card shadow-[var(--shadow-card)] md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Produk &amp; SKU</TableHead>
                      <TableHead>Kategori</TableHead>
                      <TableHead>Stok &amp; Indikator</TableHead>
                      <TableHead className="text-center">Min. Stok</TableHead>
                      {isAdmin ? (
                        <TableHead className="pr-5 text-right">
                          Aksi Stok
                        </TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {products.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="pl-5">
                          <div className="flex items-center gap-3">
                            <ProductAvatar
                              imageUrl={item.imageUrl}
                              name={item.name}
                              categoryName={item.category.name}
                            />
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">
                                {item.name}
                              </p>
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {item.sku}
                                {!item.isActive ? " · Tidak Tersedia" : ""}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-0.5">
                            <Badge variant="secondary" className="w-fit text-xs">
                              {item.category.name}
                            </Badge>
                            {isAdmin && item.supplier ? (
                              <span className="max-w-36 truncate text-[11px] text-muted-foreground">
                                {item.supplier.name}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <StockIndicator item={item} />
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="inline-flex items-center gap-1">
                            <span className="text-xs font-medium tabular-nums">
                              {formatNumber(item.minStock)} {item.unit}
                            </span>
                            {isAdmin ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-7"
                                onClick={() => openMinStockDialog(item)}
                                title="Atur batas minimum stok"
                                aria-label={`Atur minimum stok ${item.name}`}
                              >
                                <Settings2
                                  className="size-3.5 text-muted-foreground"
                                  aria-hidden="true"
                                />
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                        {isAdmin ? (
                          <TableCell className="pr-5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs text-success hover:bg-success/10 hover:text-success"
                                onClick={() => openActionDialog("IN", item.id)}
                                title="Catat stok masuk"
                              >
                                + Masuk
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                disabled={item.stock === 0}
                                onClick={() => openActionDialog("OUT", item.id)}
                                title="Catat stok keluar"
                              >
                                - Keluar
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-7"
                                onClick={() =>
                                  openActionDialog("ADJUSTMENT", item.id)
                                }
                                title="Penyesuaian stok (opname)"
                                aria-label={`Sesuaikan stok ${item.name}`}
                              >
                                <SlidersHorizontal
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-7 text-danger hover:text-danger"
                                disabled={item.stock === 0}
                                onClick={() =>
                                  openActionDialog("WASTE", item.id)
                                }
                                title="Catat waste / kedaluwarsa"
                                aria-label={`Catat waste ${item.name}`}
                              >
                                <Trash2
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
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
                {products.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]"
                  >
                    <div className="flex items-start gap-3">
                      <ProductAvatar
                        imageUrl={item.imageUrl}
                        name={item.name}
                        categoryName={item.category.name}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-foreground">
                          {item.name}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {item.sku} · {item.category.name}
                        </p>
                        <div className="mt-2">
                          <StockIndicator item={item} />
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                      <span className="text-xs text-muted-foreground">
                        Min. {formatNumber(item.minStock)} {item.unit}
                      </span>
                      {isAdmin ? (
                        <div className="flex flex-wrap items-center gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => openActionDialog("IN", item.id)}
                          >
                            + Masuk
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            disabled={item.stock === 0}
                            onClick={() => openActionDialog("OUT", item.id)}
                          >
                            - Keluar
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() =>
                              openActionDialog("ADJUSTMENT", item.id)
                            }
                          >
                            Opname
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs text-danger"
                            disabled={item.stock === 0}
                            onClick={() => openActionDialog("WASTE", item.id)}
                          >
                            Waste
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              {overviewMeta && overviewMeta.totalPages > 1 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs shadow-[var(--shadow-card)]">
                  <span className="text-muted-foreground">
                    Halaman {overviewMeta.page} dari {overviewMeta.totalPages} (
                    {overviewMeta.total} produk)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={overviewMeta.page <= 1}
                      onClick={() => setStockPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                      Sebelumnya
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={overviewMeta.page >= overviewMeta.totalPages}
                      onClick={() =>
                        setStockPage((p) =>
                          Math.min(overviewMeta.totalPages, p + 1),
                        )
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
        </div>
      ) : (
        /* TAB 2: RIWAYAT MUTASI STOK */
        <div className="space-y-4">
          {/* Filter Bar Riwayat Mutasi */}
          <FilterPanel>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_180px_150px_145px_145px_auto]">
              <div className="space-y-1.5">
                <Label
                  htmlFor="mov-search"
                  className="text-xs text-muted-foreground"
                >
                  Cari mutasi
                </Label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="mov-search"
                    value={movSearch}
                    onChange={(e) => {
                      setMovSearch(e.target.value);
                      setMovPage(1);
                    }}
                    placeholder="Produk, SKU, catatan, atau petugas..."
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="mov-product"
                  className="text-xs text-muted-foreground"
                >
                  Produk
                </Label>
                <Select
                  id="mov-product"
                  value={movProductFilter}
                  onChange={(e) => {
                    setMovProductFilter(e.target.value);
                    setMovPage(1);
                  }}
                >
                  <option value="">Semua produk</option>
                  {allProductsForSelect.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="mov-type"
                  className="text-xs text-muted-foreground"
                >
                  Jenis mutasi
                </Label>
                <Select
                  id="mov-type"
                  value={movTypeFilter}
                  onChange={(e) => {
                    setMovTypeFilter(
                      e.target.value as StockMovementType | "",
                    );
                    setMovPage(1);
                  }}
                >
                  <option value="">Semua jenis</option>
                  <option value="IN">Stok Masuk</option>
                  <option value="OUT">Stok Keluar</option>
                  <option value="ADJUSTMENT">Penyesuaian</option>
                  <option value="WASTE">Waste / Basi</option>
                  <option value="VOID_RETURN">Retur Void</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="mov-start"
                  className="text-xs text-muted-foreground"
                >
                  Dari tanggal
                </Label>
                <Input
                  id="mov-start"
                  type="date"
                  value={movStartDate}
                  onChange={(e) => {
                    setMovStartDate(e.target.value);
                    setMovPage(1);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="mov-end"
                  className="text-xs text-muted-foreground"
                >
                  Sampai tanggal
                </Label>
                <Input
                  id="mov-end"
                  type="date"
                  value={movEndDate}
                  onChange={(e) => {
                    setMovEndDate(e.target.value);
                    setMovPage(1);
                  }}
                />
              </div>

              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full lg:w-auto"
                  disabled={!hasMovFilters}
                  onClick={() => {
                    setMovSearch("");
                    setMovProductFilter("");
                    setMovTypeFilter("");
                    setMovStartDate("");
                    setMovEndDate("");
                    setMovPage(1);
                  }}
                >
                  <X aria-hidden="true" />
                  Reset
                </Button>
              </div>
            </div>
          </FilterPanel>

          {movementsError ? (
            <ErrorState
              title="Gagal memuat riwayat mutasi"
              description={movementsError}
              onRetry={refreshAll}
            />
          ) : null}

          {loadingMovements && movements.length === 0 ? (
            <div className="space-y-3">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          ) : movements.length === 0 ? (
            <EmptyState
              icon={History}
              title={
                hasMovFilters
                  ? "Tidak ada mutasi stok yang cocok"
                  : "Belum ada riwayat mutasi stok"
              }
              description={
                hasMovFilters
                  ? "Coba ubah rentang tanggal, produk, jenis mutasi, atau kata kunci pencarian."
                  : "Setiap pencatatan stok masuk, keluar, penyesuaian, waste, dan transaksi kasir akan tercatat di sini."
              }
            />
          ) : (
            <>
              {/* Desktop & Tablet Movements Table */}
              <div className="hidden overflow-x-auto rounded-xl border border-border bg-card shadow-[var(--shadow-card)] md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Tanggal</TableHead>
                      <TableHead>Produk</TableHead>
                      <TableHead>Jenis Mutasi</TableHead>
                      <TableHead className="text-right">Jumlah</TableHead>
                      <TableHead className="text-center">
                        Sebelum → Sesudah
                      </TableHead>
                      <TableHead>Petugas</TableHead>
                      <TableHead className="pr-5">Catatan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movements.map((mov) => {
                      const badge = movementBadgeConfig[mov.type];
                      const isPositive = mov.delta > 0;
                      return (
                        <TableRow key={mov.id}>
                          <TableCell className="pl-5 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                            {formatDateTime(mov.createdAt)}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span className="font-medium text-foreground">
                                {mov.product.name}
                              </span>
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {mov.product.sku}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={badge.className}>
                              {badge.label}
                            </Badge>
                          </TableCell>
                          <TableCell
                            className={`text-right font-semibold tabular-nums ${
                              isPositive ? "text-success" : "text-danger"
                            }`}
                          >
                            {isPositive ? "+" : ""}
                            {formatNumber(mov.delta)} {mov.product.unit}
                          </TableCell>
                          <TableCell className="text-center text-xs tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="text-muted-foreground">
                                {formatNumber(mov.stockBefore)}
                              </span>
                              <ArrowRight
                                className="size-3 text-muted-foreground"
                                aria-hidden="true"
                              />
                              <strong className="text-foreground">
                                {formatNumber(mov.stockAfter)}
                              </strong>
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col text-xs">
                              <span className="font-medium text-foreground">
                                {mov.creator.name}
                              </span>
                              {isAdmin && mov.supplier ? (
                                <span className="max-w-36 truncate text-[11px] text-muted-foreground">
                                  {mov.supplier.name}
                                </span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="max-w-xs pr-5">
                            <p className="line-clamp-2 text-xs text-muted-foreground">
                              {mov.notes ?? "—"}
                            </p>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Movements Cards */}
              <div className="space-y-3 md:hidden">
                {movements.map((mov) => {
                  const badge = movementBadgeConfig[mov.type];
                  const isPositive = mov.delta > 0;
                  return (
                    <div
                      key={mov.id}
                      className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {mov.product.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDateTime(mov.createdAt)} · {mov.creator.name}
                          </p>
                        </div>
                        <Badge variant="outline" className={badge.className}>
                          {badge.label}
                        </Badge>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-xs tabular-nums">
                        <span
                          className={`font-semibold ${
                            isPositive ? "text-success" : "text-danger"
                          }`}
                        >
                          {isPositive ? "+" : ""}
                          {formatNumber(mov.delta)} {mov.product.unit}
                        </span>
                        <span className="text-muted-foreground">
                          Stok: {formatNumber(mov.stockBefore)} →{" "}
                          <strong className="text-foreground">
                            {formatNumber(mov.stockAfter)}
                          </strong>
                        </span>
                      </div>

                      {mov.notes ? (
                        <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
                          {mov.notes}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {movementsMeta && movementsMeta.totalPages > 1 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs shadow-[var(--shadow-card)]">
                  <span className="text-muted-foreground">
                    Halaman {movementsMeta.page} dari {movementsMeta.totalPages}{" "}
                    ({movementsMeta.total} mutasi)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={movementsMeta.page <= 1}
                      onClick={() => setMovPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                      Sebelumnya
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={movementsMeta.page >= movementsMeta.totalPages}
                      onClick={() =>
                        setMovPage((p) =>
                          Math.min(movementsMeta.totalPages, p + 1),
                        )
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
        </div>
      )}

      {/* Dialog Admin */}
      {isAdmin ? (
        <>
          <StockMovementDialog
            open={dialogOpen}
            onOpenChange={setDialogOpen}
            mode={dialogMode}
            initialProductId={dialogProductId}
            products={allProductsForSelect}
            suppliers={suppliers}
            submitting={dialogSubmitting}
            error={dialogError}
            onSubmitIn={(payload: StockInPayload) =>
              handleStockAction(
                createStockIn,
                payload,
                "Stok masuk berhasil dicatat",
              )
            }
            onSubmitOut={(payload: StockOutPayload) =>
              handleStockAction(
                createStockOut,
                payload,
                "Stok keluar berhasil dicatat",
              )
            }
            onSubmitAdjustment={(payload: StockAdjustmentPayload) =>
              handleStockAction(
                createStockAdjustment,
                payload,
                "Penyesuaian stok berhasil disimpan",
              )
            }
            onSubmitWaste={(payload: StockWastePayload) =>
              handleStockAction(
                createStockWaste,
                payload,
                "Waste / kedaluwarsa berhasil dicatat",
              )
            }
          />

          <MinStockDialog
            open={minStockOpen}
            onOpenChange={setMinStockOpen}
            product={minStockTarget}
            submitting={minStockSubmitting}
            error={minStockError}
            onSubmit={handleMinStockSubmit}
          />
        </>
      ) : null}
    </div>
  );
}
