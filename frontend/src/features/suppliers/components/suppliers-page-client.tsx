"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Croissant,
  Info,
  LoaderCircle,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Power,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Truck,
  X,
  XCircle,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FilterPanel } from "@/components/shared/filter-panel";
import { PageHeader } from "@/components/shared/page-header";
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
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatNumber } from "@/lib/format";
import type {
  SupplierItem,
  SupplierListMeta,
  SupplierPayload,
} from "@/types/supplier";

import {
  createSupplier,
  deleteSupplier,
  listSuppliers,
  updateSupplier,
  updateSupplierStatus,
} from "../api/suppliers-api";
import { DeleteSupplierDialog } from "./delete-supplier-dialog";
import { SupplierFormDialog } from "./supplier-form-dialog";

export function SuppliersPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [statusFilter, setStatusFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);

  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [meta, setMeta] = useState<SupplierListMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierItem | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<SupplierItem | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [togglingId, setTogglingId] = useState<string | null>(null);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    if (!isAdmin) return;

    let active = true;

    async function load() {
      try {
        const result = await listSuppliers({
          q: debouncedSearch,
          isActive: statusFilter,
          page,
          pageSize,
        });

        if (!active) return;
        setSuppliers(result.suppliers);
        setMeta(result.meta);
        setError(null);
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Gagal memuat daftar supplier GANZU BAKERY.",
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

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={Shield}
          title="Akses Terbatas (Khusus Admin)"
          description="Halaman Manajemen Supplier GANZU BAKERY hanya dapat diakses oleh Administrator untuk pengelolaan pemasok bahan baku dan stok toko."
          action={
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard">Kembali ke Dashboard</Link>
            </Button>
          }
        />
      </div>
    );
  }

  function openCreateDialog() {
    setEditing(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(item: SupplierItem) {
    setEditing(item);
    setFormError(null);
    setFormOpen(true);
  }

  async function handleFormSubmit(input: SupplierPayload) {
    setFormSubmitting(true);
    setFormError(null);

    try {
      if (editing) {
        await updateSupplier(editing.id, input);
        toast({
          variant: "success",
          title: "Supplier diperbarui",
          description: `Data supplier "${input.name}" berhasil diperbarui.`,
        });
      } else {
        await createSupplier(input);
        setPage(1);
        toast({
          variant: "success",
          title: "Supplier ditambahkan",
          description: `Supplier "${input.name}" berhasil ditambahkan.`,
        });
      }
      setFormOpen(false);
      refresh();
    } catch (submitError) {
      const message = getApiErrorMessage(
        submitError,
        "Gagal menyimpan data supplier.",
      );
      setFormError(message);
      toast({
        variant: "error",
        title: "Gagal menyimpan supplier",
        description: message,
      });
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleToggleStatus(item: SupplierItem) {
    setTogglingId(item.id);
    try {
      const nextActive = !item.isActive;
      await updateSupplierStatus(item.id, nextActive);
      toast({
        variant: "success",
        title: nextActive ? "Supplier diaktifkan" : "Supplier dinonaktifkan",
        description: `Supplier "${item.name}" berhasil ${nextActive ? "diaktifkan" : "dinonaktifkan"}.`,
      });
      refresh();
    } catch (toggleError) {
      toast({
        variant: "error",
        title: "Gagal mengubah status supplier",
        description: getApiErrorMessage(
          toggleError,
          "Status supplier tidak dapat diubah.",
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
      await deleteSupplier(id);
      setDeleteOpen(false);
      setDeleteTarget(null);
      if (suppliers.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        refresh();
      }
      toast({
        variant: "success",
        title: "Supplier dihapus",
        description: "Data supplier berhasil dihapus.",
      });
    } catch (err) {
      const message = getApiErrorMessage(err, "Gagal menghapus supplier.");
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

  const hasFilters = Boolean(search || statusFilter);
  const summary = meta?.summary ?? {
    totalSuppliers: suppliers.length,
    activeSuppliers: 0,
    inactiveSuppliers: 0,
    linkedProducts: 0,
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manajemen Supplier"
        eyebrow="Master Data"
        description="Kelola daftar pemasok bahan baku, kemasan, dan produk pendamping untuk operasional harian GANZU BAKERY."
        badge={
          <Badge variant="muted" className="gap-1">
            <Shield className="size-3" aria-hidden="true" />
            Admin Only
          </Badge>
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
            <Button type="button" size="sm" onClick={openCreateDialog}>
              <Plus aria-hidden="true" />
              Tambah Supplier
            </Button>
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
            GANZU BAKERY lalu jalankan migrasi &amp; seed agar data supplier
            tersimpan terpisah dari database Hotel lama.
          </AlertDescription>
        </Alert>
      ) : null}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total Supplier"
          value={formatNumber(summary.totalSuppliers)}
          icon={Truck}
          tone="brand"
        />
        <StatCard
          label="Supplier Aktif"
          value={formatNumber(summary.activeSuppliers)}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Supplier Nonaktif"
          value={formatNumber(summary.inactiveSuppliers)}
          icon={XCircle}
          tone="neutral"
        />
        <StatCard
          label="Produk Terhubung"
          value={formatNumber(summary.linkedProducts)}
          icon={Croissant}
          tone="warning"
        />
      </section>

      <FilterPanel>
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.6fr)_200px_auto]">
          <div className="space-y-1.5">
            <Label
              htmlFor="supplier-search"
              className="text-xs text-muted-foreground"
            >
              Cari supplier
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="supplier-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Nama supplier, PIC, telepon, email, atau alamat..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="supplier-status-filter"
              className="text-xs text-muted-foreground"
            >
              Status
            </Label>
            <Select
              id="supplier-status-filter"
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
      </FilterPanel>

      {error ? (
        <ErrorState
          title="Gagal memuat supplier"
          description={error}
          onRetry={refresh}
        />
      ) : null}

      {/* Content */}
      {loading && suppliers.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
      ) : suppliers.length === 0 ? (
        <EmptyState
          icon={Truck}
          title={
            hasFilters ? "Tidak ada supplier yang cocok" : "Belum ada supplier"
          }
          description={
            hasFilters
              ? "Ubah kata kunci pencarian atau reset filter untuk melihat seluruh pemasok."
              : "Tambahkan pemasok bahan baku bakery untuk memudahkan pemesanan dan pencatatan stok masuk."
          }
          action={
            !hasFilters ? (
              <Button type="button" size="sm" onClick={openCreateDialog}>
                <Plus aria-hidden="true" />
                Tambah Supplier Pertama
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
                  <TableHead className="pl-5">Supplier &amp; PIC</TableHead>
                  <TableHead>Kontak</TableHead>
                  <TableHead>Alamat &amp; Catatan</TableHead>
                  <TableHead className="text-center">Produk</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-5 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {suppliers.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="pl-5">
                      <div className="flex flex-col">
                        <span className="font-medium text-foreground">
                          {item.name}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {item.contactPerson
                            ? `PIC: ${item.contactPerson}`
                            : "PIC belum diisi"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-0.5 text-xs">
                        <div className="flex items-center gap-1.5 text-foreground">
                          <Phone
                            className="size-3 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <span>{item.phone}</span>
                        </div>
                        {item.email ? (
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <Mail className="size-3" aria-hidden="true" />
                            <span className="max-w-44 truncate">
                              {item.email}
                            </span>
                          </div>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <div className="space-y-0.5 text-xs text-muted-foreground">
                        {item.address ? (
                          <p className="line-clamp-1">{item.address}</p>
                        ) : (
                          <p>—</p>
                        )}
                        {item.notes ? (
                          <p className="line-clamp-1 text-[11px] italic">
                            {item.notes}
                          </p>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-col items-center gap-1">
                        <Badge variant="secondary" className="tabular-nums">
                          {formatNumber(item.productCount)} produk
                        </Badge>
                        {typeof item.purchaseCount === "number" &&
                        item.purchaseCount > 0 ? (
                          <span className="text-[11px] text-muted-foreground tabular-nums">
                            {formatNumber(item.purchaseCount)} PO
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      {item.isActive ? (
                        <Badge variant="success">Aktif</Badge>
                      ) : (
                        <Badge variant="muted">Nonaktif</Badge>
                      )}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={() => openEditDialog(item)}
                          title="Edit supplier"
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
                              ? "Nonaktifkan supplier"
                              : "Aktifkan supplier"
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
                          className="size-8 text-danger hover:text-danger"
                          onClick={() => {
                            setDeleteTarget(item);
                            setDeleteError(null);
                            setDeleteOpen(true);
                          }}
                          title="Hapus supplier"
                          aria-label={`Hapus ${item.name}`}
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

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {suppliers.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {item.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {item.contactPerson
                        ? `PIC: ${item.contactPerson}`
                        : "Tanpa PIC"}
                    </p>
                  </div>
                  {item.isActive ? (
                    <Badge variant="success" className="shrink-0">
                      Aktif
                    </Badge>
                  ) : (
                    <Badge variant="muted" className="shrink-0">
                      Nonaktif
                    </Badge>
                  )}
                </div>

                <div className="mt-2.5 space-y-1 text-xs text-muted-foreground">
                  <p className="flex items-center gap-1.5 text-foreground">
                    <Phone className="size-3" aria-hidden="true" />
                    {item.phone}
                  </p>
                  {item.email ? (
                    <p className="flex items-center gap-1.5 truncate">
                      <Mail className="size-3 shrink-0" aria-hidden="true" />
                      {item.email}
                    </p>
                  ) : null}
                  {item.address ? (
                    <p className="flex items-start gap-1.5">
                      <MapPin
                        className="mt-0.5 size-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="line-clamp-2">{item.address}</span>
                    </p>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <span className="text-xs text-muted-foreground">
                    {formatNumber(item.productCount)} produk
                  </span>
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
                      className="h-7 px-2 text-xs text-danger"
                      onClick={() => {
                        setDeleteTarget(item);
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs shadow-[var(--shadow-card)]">
              <span className="text-muted-foreground">
                Halaman {meta.page} dari {meta.totalPages} ({meta.total}{" "}
                supplier)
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

      <SupplierFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        initial={editing}
        submitting={formSubmitting}
        error={formError}
        onSubmit={handleFormSubmit}
      />

      <DeleteSupplierDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        supplier={deleteTarget}
        submitting={deleteSubmitting}
        error={deleteError}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
