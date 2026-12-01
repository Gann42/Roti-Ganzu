"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Barcode,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Croissant,
  Eye,
  Info,
  LoaderCircle,
  PackageX,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
  Wheat,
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
import { formatCurrency, formatNumber } from "@/lib/format";
import type { CategoryItem } from "@/types/category";
import type {
  ProductItem,
  ProductListMeta,
  ProductPayload,
  ProductType,
  StockFilter,
} from "@/types/product";
import type { SupplierItem } from "@/types/supplier";

import {
  createProduct,
  deleteProduct,
  listProducts,
  updateProduct,
  updateProductStatus,
} from "../api/products-api";
import { DeleteProductDialog } from "./delete-product-dialog";
import { ProductDetailDialog } from "./product-detail-dialog";
import { ProductFormDialog } from "./product-form-dialog";

function ProductThumb({
  imageUrl,
  name,
  categoryName,
}: {
  imageUrl: string | null;
  name: string;
  categoryName?: string | null;
}) {
  return (
    <div className="flex h-11 w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border/80 bg-muted/35">
      <ProductImage
        imageUrl={imageUrl}
        name={name}
        categoryName={categoryName}
        variant="thumb"
      />
    </div>
  );
}

function ProductTypeBadge({ productType }: { productType: ProductType }) {
  if (productType === "RAW_MATERIAL") {
    return (
      <Badge variant="warning" className="w-fit gap-1">
        <Wheat className="size-3" aria-hidden="true" />
        Bahan Baku
      </Badge>
    );
  }

  return (
    <Badge variant="outline" className="w-fit gap-1 border-primary/25 bg-primary/[0.06] text-primary">
      <Croissant className="size-3" aria-hidden="true" />
      Produk Jadi
    </Badge>
  );
}

function StockBadge({ product }: { product: ProductItem }) {
  if (product.stock === 0) {
    return (
      <Badge variant="danger" className="tabular-nums">
        Habis (0 {product.unit})
      </Badge>
    );
  }

  if (product.isLowStock) {
    return (
      <Badge variant="warning" className="tabular-nums">
        Menipis · {formatNumber(product.stock)} {product.unit}
      </Badge>
    );
  }

  return (
    <Badge variant="success" className="tabular-nums">
      {formatNumber(product.stock)} {product.unit}
    </Badge>
  );
}

export function ProductsPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [productTypeFilter, setProductTypeFilter] = useState<"" | ProductType>(
    "",
  );
  const [categoryFilter, setCategoryFilter] = useState("");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [statusFilter, setStatusFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [meta, setMeta] = useState<ProductListMeta | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detailTarget, setDetailTarget] = useState<ProductItem | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ProductItem | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [togglingId, setTogglingId] = useState<string | null>(null);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  // Muat daftar kategori & supplier (khusus Admin) untuk dropdown filter dan form.
  useEffect(() => {
    let active = true;

    async function loadOptions() {
      try {
        const catRes = await listCategories({ page: 1, pageSize: 100 });
        if (active) setCategories(catRes.categories);
      } catch {
        // Biarkan kosong jika gagal; error utama ditampilkan di daftar produk.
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

    void loadOptions();

    return () => {
      active = false;
    };
  }, [isAdmin, refreshKey]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const result = await listProducts({
          q: debouncedSearch,
          productType: isAdmin ? productTypeFilter || undefined : "FINISHED_GOOD",
          categoryId: categoryFilter || undefined,
          stockStatus: stockFilter,
          isActive: isAdmin ? statusFilter : "true",
          page,
          pageSize,
        });

        if (!active) return;
        setProducts(result.products);
        setMeta(result.meta);
        setError(null);
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Gagal memuat daftar produk GANZU BAKERY.",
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
    debouncedSearch,
    productTypeFilter,
    categoryFilter,
    stockFilter,
    statusFilter,
    isAdmin,
    page,
    pageSize,
    refreshKey,
  ]);

  function openCreateDialog() {
    setEditing(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(item: ProductItem) {
    setEditing(item);
    setFormError(null);
    setFormOpen(true);
  }

  function openDetailDialog(item: ProductItem) {
    setDetailTarget(item);
    setDetailOpen(true);
  }

  async function handleFormSubmit(input: ProductPayload) {
    setFormSubmitting(true);
    setFormError(null);

    try {
      if (editing) {
        await updateProduct(editing.id, input);
        toast({
          variant: "success",
          title: "Produk diperbarui",
          description: `Produk "${input.name}" berhasil diperbarui.`,
        });
      } else {
        await createProduct(input);
        setPage(1);
        toast({
          variant: "success",
          title: "Produk ditambahkan",
          description: `Produk "${input.name}" berhasil ditambahkan ke katalog.`,
        });
      }
      setFormOpen(false);
      refresh();
    } catch (submitError) {
      const message = getApiErrorMessage(
        submitError,
        "Gagal menyimpan data produk.",
      );
      setFormError(message);
      toast({
        variant: "error",
        title: "Gagal menyimpan produk",
        description: message,
      });
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleToggleStatus(item: ProductItem) {
    setTogglingId(item.id);
    try {
      const nextActive = !item.isActive;
      await updateProductStatus(item.id, nextActive);
      toast({
        variant: "success",
        title: nextActive ? "Produk tersedia" : "Produk tidak tersedia",
        description: `"${item.name}" ditandai ${nextActive ? "tersedia" : "tidak tersedia"}.`,
      });
      refresh();
    } catch (toggleError) {
      toast({
        variant: "error",
        title: "Gagal mengubah status produk",
        description: getApiErrorMessage(
          toggleError,
          "Status produk tidak dapat diubah.",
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
      await deleteProduct(id);
      setDeleteOpen(false);
      setDeleteTarget(null);
      if (products.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        refresh();
      }
      toast({
        variant: "success",
        title: "Produk dihapus",
        description: "Produk berhasil dihapus dari katalog.",
      });
    } catch (err) {
      const message = getApiErrorMessage(err, "Gagal menghapus produk.");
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

  const hasFilters = Boolean(
    search ||
      categoryFilter ||
      stockFilter !== "all" ||
      (isAdmin && (statusFilter || productTypeFilter)),
  );

  const summary = meta?.summary ?? {
    totalProducts: products.length,
    activeProducts: 0,
    unavailableProducts: 0,
    lowStockProducts: 0,
    outOfStockProducts: 0,
    finishedGoodProducts: 0,
    rawMaterialProducts: 0,
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={isAdmin ? "Manajemen Produk" : "Katalog Produk"}
        eyebrow="Master Data"
        description={
          isAdmin
            ? "Kelola produk jadi untuk POS dan bahan baku untuk resep & produksi beserta SKU, barcode, harga, stok, dan satuan."
            : "Lihat daftar produk jadi tersedia, harga jual, SKU/barcode, dan sisa stok untuk mendukung transaksi kasir."
        }
        badge={
          !isAdmin ? (
            <Badge variant="muted">Mode Kasir · Baca Saja</Badge>
          ) : null
        }
        actions={
          <>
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
                Tambah Produk
              </Button>
            ) : null}
          </>
        }
      />

      {/* Banner jika BAKERY_DATABASE_URL belum dikonfigurasi */}
      {meta?.bakeryDatabaseReady === false ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertTitle>Database GANZU BAKERY Belum Terhubung</AlertTitle>
          <AlertDescription>
            <code>BAKERY_DATABASE_URL</code> belum diisi di{" "}
            <code>backend/.env</code>. Isi URL database PostgreSQL khusus
            GANZU BAKERY lalu jalankan migrasi &amp; seed agar seluruh katalog
            produk aktif tanpa menyentuh database Hotel lama.
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total Produk"
          value={formatNumber(summary.totalProducts)}
          icon={Croissant}
          tone="brand"
          hint={
            isAdmin && summary.rawMaterialProducts !== undefined
              ? `${formatNumber(summary.finishedGoodProducts ?? 0)} jadi · ${formatNumber(summary.rawMaterialProducts)} bahan baku`
              : undefined
          }
        />
        <StatCard
          label="Tersedia"
          value={formatNumber(summary.activeProducts)}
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

      <FilterPanel>
        <div
          className={
            isAdmin
              ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-12"
              : "grid gap-3 md:grid-cols-[minmax(0,1.4fr)_200px_180px_auto]"
          }
        >
          <div className={isAdmin ? "space-y-1.5 sm:col-span-2 lg:col-span-5" : "space-y-1.5"}>
            <Label
              htmlFor="product-search"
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
                id="product-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Nama produk, SKU, atau barcode..."
                className="pl-9"
              />
            </div>
          </div>

          {isAdmin ? (
            <div className="space-y-1.5 lg:col-span-3">
              <Label
                htmlFor="product-type-filter"
                className="text-xs text-muted-foreground"
              >
                Tipe produk
              </Label>
              <Select
                id="product-type-filter"
                value={productTypeFilter}
                onChange={(e) => {
                  setProductTypeFilter(e.target.value as "" | ProductType);
                  setPage(1);
                }}
              >
                <option value="">Semua tipe</option>
                <option value="FINISHED_GOOD">Produk Jadi (POS)</option>
                <option value="RAW_MATERIAL">Bahan Baku</option>
              </Select>
            </div>
          ) : null}

          <div className={isAdmin ? "space-y-1.5 lg:col-span-4" : "space-y-1.5"}>
            <Label
              htmlFor="product-category-filter"
              className="text-xs text-muted-foreground"
            >
              Kategori
            </Label>
            <Select
              id="product-category-filter"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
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

          <div className={isAdmin ? "space-y-1.5 lg:col-span-4" : "space-y-1.5"}>
            <Label
              htmlFor="product-stock-filter"
              className="text-xs text-muted-foreground"
            >
              Kondisi stok
            </Label>
            <Select
              id="product-stock-filter"
              value={stockFilter}
              onChange={(e) => {
                setStockFilter(e.target.value as StockFilter);
                setPage(1);
              }}
            >
              <option value="all">Semua stok</option>
              <option value="available">Stok tersedia (&gt; 0)</option>
              <option value="low">Stok menipis</option>
              <option value="out">Stok habis (0)</option>
            </Select>
          </div>

          {isAdmin ? (
            <div className="space-y-1.5 lg:col-span-4">
              <Label
                htmlFor="product-status-filter"
                className="text-xs text-muted-foreground"
              >
                Ketersediaan
              </Label>
              <Select
                id="product-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as "" | "true" | "false");
                  setPage(1);
                }}
              >
                <option value="">Semua status</option>
                <option value="true">Tersedia</option>
                <option value="false">Tidak Tersedia</option>
              </Select>
            </div>
          ) : null}

          <div
            className={
              isAdmin
                ? "flex items-end sm:col-span-2 lg:col-span-4 lg:justify-end"
                : "flex items-end"
            }
          >
            <Button
              type="button"
              variant="outline"
              className="w-full lg:w-auto"
              onClick={() => {
                setSearch("");
                setProductTypeFilter("");
                setCategoryFilter("");
                setStockFilter("all");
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
      </FilterPanel>

      {error ? (
        <ErrorState
          title="Gagal memuat produk"
          description={error}
          onRetry={refresh}
        />
      ) : null}

      {/* Content */}
      {loading && products.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          icon={Croissant}
          title={hasFilters ? "Tidak ada produk yang cocok" : "Belum ada produk"}
          description={
            hasFilters
              ? "Coba ubah kata kunci pencarian atau reset filter untuk melihat seluruh katalog."
              : isAdmin
                ? "Mulai tambahkan produk roti, kue, pastry, cookies, donat, atau minuman ke katalog GANZU BAKERY."
                : "Belum ada produk tersedia pada katalog saat ini."
          }
          action={
            isAdmin && !hasFilters ? (
              <Button type="button" size="sm" onClick={openCreateDialog}>
                <Plus aria-hidden="true" />
                Tambah Produk Pertama
              </Button>
            ) : null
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
                  <TableHead>Tipe &amp; Kategori</TableHead>
                  <TableHead className="text-right">Harga Normal</TableHead>
                  <TableHead>Pengaturan Diskon</TableHead>
                  <TableHead className="text-right">Harga Setelah Diskon</TableHead>
                  {isAdmin ? (
                    <TableHead className="text-right">Modal</TableHead>
                  ) : null}
                  <TableHead className="text-center">Stok &amp; Satuan</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-5 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="pl-5">
                      <button
                        type="button"
                        onClick={() => openDetailDialog(item)}
                        className="group flex w-full items-center gap-3 text-left"
                      >
                        <ProductThumb
                          imageUrl={item.imageUrl}
                          name={item.name}
                          categoryName={item.category.name}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground transition-colors group-hover:text-primary">
                            {item.name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                            <span className="font-mono">{item.sku}</span>
                            {item.barcode ? (
                              <span className="inline-flex items-center gap-1 font-mono">
                                <Barcode
                                  className="size-3"
                                  aria-hidden="true"
                                />
                                {item.barcode}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </button>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <ProductTypeBadge productType={item.productType} />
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
                    <TableCell className="text-right font-medium tabular-nums">
                      {item.productType === "RAW_MATERIAL" &&
                      item.sellingPrice === 0 ? (
                        <span className="text-xs font-normal text-muted-foreground">
                          Tidak dijual di POS
                        </span>
                      ) : item.discountEnabled && item.discountAmount > 0 ? (
                        <span className="text-muted-foreground line-through">
                          {formatCurrency(item.sellingPrice)}
                        </span>
                      ) : (
                        formatCurrency(item.sellingPrice)
                      )}
                    </TableCell>
                    <TableCell>
                      {item.productType === "RAW_MATERIAL" ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : item.discountEnabled && item.discountAmount > 0 ? (
                        <div className="space-y-0.5">
                          <Badge variant="success" className="text-[11px]">
                            Diskon Aktif
                          </Badge>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {item.discountType === "PERCENTAGE"
                              ? `Persentase · ${item.discountValue}%`
                              : `Nominal · ${formatCurrency(item.discountValue)}`}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          <Badge variant="muted" className="text-[11px]">
                            Diskon Nonaktif
                          </Badge>
                          <p className="text-[11px] text-muted-foreground tabular-nums">
                            {item.discountType !== "NONE" && item.discountValue > 0
                              ? item.discountType === "PERCENTAGE"
                                ? `Persentase · ${item.discountValue}%`
                                : `Nominal · ${formatCurrency(item.discountValue)}`
                              : "—"}
                          </p>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {item.productType === "RAW_MATERIAL" &&
                      item.sellingPrice === 0 ? (
                        <span className="text-xs font-normal text-muted-foreground">
                          —
                        </span>
                      ) : item.discountEnabled && item.discountAmount > 0 ? (
                        <span className="text-success">
                          {formatCurrency(item.discountedPrice)}
                        </span>
                      ) : (
                        formatCurrency(item.sellingPrice)
                      )}
                    </TableCell>
                    {isAdmin ? (
                      <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                        {formatCurrency(item.costPrice ?? 0)}
                      </TableCell>
                    ) : null}
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center gap-0.5">
                        <StockBadge product={item} />
                        <span className="text-[10px] text-muted-foreground tabular-nums">
                          Min. {formatNumber(item.minStock)} {item.unit}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {item.isActive ? (
                        <Badge variant="success">Tersedia</Badge>
                      ) : (
                        <Badge variant="muted">Tidak Tersedia</Badge>
                      )}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={() => openDetailDialog(item)}
                          title="Lihat detail produk"
                          aria-label={`Detail ${item.name}`}
                        >
                          <Eye className="size-3.5" aria-hidden="true" />
                        </Button>
                        {isAdmin ? (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              onClick={() => openEditDialog(item)}
                              title="Edit produk"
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
                                  ? "Tandai tidak tersedia"
                                  : "Tandai tersedia"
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
                                <Power
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              )}
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-8 text-danger hover:text-danger"
                              onClick={() => {
                                setDeleteTarget(item);
                                setDeleteError(null);
                                setDeleteOpen(true);
                              }}
                              title="Hapus produk"
                              aria-label={`Hapus ${item.name}`}
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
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

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {products.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start gap-3">
                  <ProductThumb
                    imageUrl={item.imageUrl}
                    name={item.name}
                    categoryName={item.category.name}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate font-medium text-foreground">
                        {item.name}
                      </p>
                      <StockBadge product={item} />
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                      {item.sku}
                      {item.barcode ? ` · ${item.barcode}` : ""}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <ProductTypeBadge productType={item.productType} />
                      <Badge variant="secondary">{item.category.name}</Badge>
                      {item.productType === "RAW_MATERIAL" &&
                      item.sellingPrice === 0 ? (
                        <span className="text-muted-foreground">
                          Tidak dijual di POS
                        </span>
                      ) : item.discountEnabled && item.discountAmount > 0 ? (
                        <span className="inline-flex flex-wrap items-center gap-1.5 tabular-nums">
                          <span className="text-muted-foreground line-through">
                            {formatCurrency(item.sellingPrice)}
                          </span>
                          <span className="font-semibold text-success">
                            {formatCurrency(item.discountedPrice)}
                          </span>
                          <Badge variant="success" className="text-[10px]">
                            Diskon Aktif (
                            {item.discountType === "PERCENTAGE"
                              ? `${item.discountValue}%`
                              : formatCurrency(item.discountValue)}
                            )
                          </Badge>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground tabular-nums">
                          {formatCurrency(item.sellingPrice)}
                          {item.productType !== "RAW_MATERIAL" ? (
                            <Badge variant="muted" className="text-[10px]">
                              Diskon Nonaktif
                            </Badge>
                          ) : null}
                        </span>
                      )}
                      {isAdmin ? (
                        <span className="text-muted-foreground tabular-nums">
                          (Modal: {formatCurrency(item.costPrice ?? 0)})
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {item.isActive ? "Tersedia" : "Tidak Tersedia"} · Min.{" "}
                    {formatNumber(item.minStock)} {item.unit}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => openDetailDialog(item)}
                    >
                      Detail
                    </Button>
                    {isAdmin ? (
                      <>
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
                          className="h-7 px-2 text-xs text-danger"
                          onClick={() => {
                            setDeleteTarget(item);
                            setDeleteError(null);
                            setDeleteOpen(true);
                          }}
                        >
                          Hapus
                        </Button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs shadow-[var(--shadow-card)]">
              <span className="text-muted-foreground">
                Halaman {meta.page} dari {meta.totalPages} ({meta.total} produk)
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

      <ProductDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        product={detailTarget}
        isAdmin={isAdmin}
        onEdit={isAdmin ? openEditDialog : undefined}
      />

      {isAdmin ? (
        <>
          <ProductFormDialog
            open={formOpen}
            onOpenChange={setFormOpen}
            initial={editing}
            categories={categories}
            suppliers={suppliers}
            submitting={formSubmitting}
            error={formError}
            onSubmit={handleFormSubmit}
          />

          <DeleteProductDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            product={deleteTarget}
            submitting={deleteSubmitting}
            error={deleteError}
            onConfirm={handleDeleteConfirm}
          />
        </>
      ) : null}
    </div>
  );
}
