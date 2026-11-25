"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  LoaderCircle,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  Truck,
  Wallet,
  X,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { listProducts } from "@/features/products";
import { listSuppliers } from "@/features/suppliers";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateOnly, formatNumber } from "@/lib/format";
import type { ProductItem } from "@/types/product";
import type {
  CreatePurchasePayload,
  PurchaseListMeta,
  PurchasePaymentStatus,
  PurchaseRecord,
  PurchaseStatus,
  ReceivePurchasePayload,
  RecordPurchasePaymentPayload,
  UpdatePurchasePayload,
} from "@/types/purchase";
import type { SupplierItem } from "@/types/supplier";

import {
  createPurchase,
  getPurchaseById,
  listPurchases,
  receivePurchaseGoods,
  recordPurchasePayment,
  updatePurchase,
  updatePurchaseStatus,
} from "../api/purchases-api";
import {
  PurchasePaymentStatusBadge,
  PurchaseStatusBadge,
} from "./purchase-badges";
import { PurchaseDetailDialog } from "./purchase-detail-dialog";
import { PurchaseFormDialog } from "./purchase-form-dialog";
import { PurchasePaymentDialog } from "./purchase-payment-dialog";
import { ReceiveGoodsDialog } from "./receive-goods-dialog";

export function PurchasesPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [supplierFilter, setSupplierFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<PurchaseStatus | "">("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<
    PurchasePaymentStatus | ""
  >("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [meta, setMeta] = useState<PurchaseListMeta | null>(null);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Dialog states
  const [formOpen, setFormOpen] = useState(false);
  const [formSession, setFormSession] = useState(0);
  const [editing, setEditing] = useState<PurchaseRecord | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [detailTarget, setDetailTarget] = useState<PurchaseRecord | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const [receiveTarget, setReceiveTarget] = useState<PurchaseRecord | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveSession, setReceiveSession] = useState(0);
  const [receiveSubmitting, setReceiveSubmitting] = useState(false);
  const [receiveError, setReceiveError] = useState<string | null>(null);

  const [payTarget, setPayTarget] = useState<PurchaseRecord | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [paySession, setPaySession] = useState(0);
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<PurchaseRecord | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [orderingId, setOrderingId] = useState<string | null>(null);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  // Load master suppliers & products untuk dropdown (khusus Admin)
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    async function loadOptions() {
      try {
        const [supRes, prodRes] = await Promise.all([
          listSuppliers({ page: 1, pageSize: 100 }),
          listProducts({ page: 1, pageSize: 100 }),
        ]);
        if (!active) return;
        setSuppliers(supRes.suppliers);
        setProducts(prodRes.products);
      } catch {
        // Error akan tertangkap saat memuat daftar utama
      }
    }

    void loadOptions();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  // Load daftar pembelian
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    async function load() {
      try {
        const res = await listPurchases({
          q: debouncedSearch,
          supplierId: supplierFilter || undefined,
          status: statusFilter,
          paymentStatus: paymentStatusFilter,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          page,
          pageSize,
        });
        if (!active) return;
        setPurchases(res.purchases);
        setMeta(res.meta);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          getApiErrorMessage(err, "Gagal memuat riwayat pembelian GANZU BAKERY."),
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
    supplierFilter,
    statusFilter,
    paymentStatusFilter,
    startDate,
    endDate,
    page,
    refreshKey,
  ]);

  if (!isAdmin) {
    return (
      <div className="space-y-4">
        <Alert variant="destructive">
          <Shield className="size-4" aria-hidden="true" />
          <AlertTitle>Akses Terbatas — Khusus Admin</AlertTitle>
          <AlertDescription>
            Modul Pembelian, Penerimaan Barang, dan Pembayaran Supplier hanya
            dapat diakses oleh akun <strong>Admin</strong> GANZU BAKERY.
          </AlertDescription>
        </Alert>
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard">
            <ArrowLeft className="mr-1.5 size-4" aria-hidden="true" />
            Kembali ke Ringkasan
          </Link>
        </Button>
      </div>
    );
  }

  function resetFilters() {
    setSearch("");
    setSupplierFilter("");
    setStatusFilter("");
    setPaymentStatusFilter("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  }

  function openCreateDialog() {
    setEditing(null);
    setFormError(null);
    setFormSession((s) => s + 1);
    setFormOpen(true);
  }

  function openEditDialog(p: PurchaseRecord) {
    setDetailOpen(false);
    setEditing(p);
    setFormError(null);
    setFormSession((s) => s + 1);
    setFormOpen(true);
  }

  async function openDetailDialog(p: PurchaseRecord) {
    setDetailTarget(p);
    setDetailOpen(true);
    try {
      const fresh = await getPurchaseById(p.id);
      setDetailTarget(fresh);
    } catch {
      // Gunakan data baris jika refresh detail gagal
    }
  }

  function openReceiveDialog(p: PurchaseRecord) {
    setDetailOpen(false);
    setReceiveTarget(p);
    setReceiveError(null);
    setReceiveSession((s) => s + 1);
    setReceiveOpen(true);
  }

  function openPayDialog(p: PurchaseRecord) {
    setDetailOpen(false);
    setPayTarget(p);
    setPayError(null);
    setPaySession((s) => s + 1);
    setPayOpen(true);
  }

  function openCancelDialog(p: PurchaseRecord) {
    setDetailOpen(false);
    setCancelTarget(p);
    setCancelReason("");
    setCancelError(null);
    setCancelOpen(true);
  }

  async function handleCreatePurchase(payload: CreatePurchasePayload) {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const created = await createPurchase(payload);
      setFormOpen(false);
      toast({
        variant: "success",
        title: "Pembelian dibuat",
        description: `${created.purchaseNumber} berhasil dibuat dengan status ${created.status}.`,
      });
      refresh();
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Gagal membuat pembelian."));
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleUpdatePurchase(
    id: string,
    payload: UpdatePurchasePayload,
  ) {
    setFormSubmitting(true);
    setFormError(null);
    try {
      const updated = await updatePurchase(id, payload);
      setFormOpen(false);
      toast({
        variant: "success",
        title: "Pembelian diperbarui",
        description: `${updated.purchaseNumber} berhasil disimpan.`,
      });
      refresh();
    } catch (err) {
      setFormError(getApiErrorMessage(err, "Gagal memperbarui pembelian."));
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleMarkOrdered(p: PurchaseRecord) {
    if (orderingId) return;
    setOrderingId(p.id);
    try {
      const updated = await updatePurchaseStatus(p.id, { status: "ORDERED" });
      setDetailOpen(false);
      toast({
        variant: "success",
        title: "Status diperbarui",
        description: `${updated.purchaseNumber} kini berstatus ORDERED dan siap menerima barang.`,
      });
      refresh();
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal mengubah status",
        description: getApiErrorMessage(err, "Tidak dapat memproses pesanan."),
      });
    } finally {
      setOrderingId(null);
    }
  }

  async function handleReceiveSubmit(
    id: string,
    payload: ReceivePurchasePayload,
  ) {
    setReceiveSubmitting(true);
    setReceiveError(null);
    try {
      const { purchase, receipt } = await receivePurchaseGoods(id, payload);
      setReceiveOpen(false);
      toast({
        variant: "success",
        title: "Penerimaan barang dicatat",
        description: `${receipt.receiptNumber} berhasil menambah stok (${receipt.totalQuantityReceived} unit). Status pembelian: ${purchase.status}.`,
      });
      refresh();
    } catch (err) {
      setReceiveError(
        getApiErrorMessage(err, "Gagal memproses penerimaan barang."),
      );
    } finally {
      setReceiveSubmitting(false);
    }
  }

  async function handlePaymentSubmit(
    id: string,
    payload: RecordPurchasePaymentPayload,
  ) {
    setPaySubmitting(true);
    setPayError(null);
    try {
      const { purchase, payment } = await recordPurchasePayment(id, payload);
      setPayOpen(false);
      toast({
        variant: "success",
        title: "Pembayaran dicatat",
        description: `${payment.paymentNumber} sebesar ${formatCurrency(payment.amount)} berhasil disimpan. Status pembayaran: ${purchase.paymentStatus}.`,
      });
      refresh();
    } catch (err) {
      setPayError(
        getApiErrorMessage(err, "Gagal mencatat pembayaran pembelian."),
      );
    } finally {
      setPaySubmitting(false);
    }
  }

  async function handleCancelSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget || cancelSubmitting) return;
    if (cancelReason.trim().length < 3) {
      setCancelError("Alasan pembatalan wajib diisi minimal 3 karakter.");
      return;
    }

    setCancelSubmitting(true);
    setCancelError(null);
    try {
      const updated = await updatePurchaseStatus(cancelTarget.id, {
        status: "CANCELLED",
        cancelReason: cancelReason.trim(),
      });
      setCancelOpen(false);
      toast({
        variant: "success",
        title: "Pembelian dibatalkan",
        description: `${updated.purchaseNumber} telah dibatalkan (stok tidak berubah).`,
      });
      refresh();
    } catch (err) {
      setCancelError(getApiErrorMessage(err, "Gagal membatalkan pembelian."));
    } finally {
      setCancelSubmitting(false);
    }
  }

  const summary = meta?.summary;
  const hasActiveFilter = Boolean(
    search ||
      supplierFilter ||
      statusFilter ||
      paymentStatusFilter ||
      startDate ||
      endDate,
  );

  return (
    <div className="space-y-6">
      {/* Header Halaman */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Pembelian & Penerimaan Barang
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Kelola pesanan pembelian bahan baku ke supplier, penerimaan barang
            (parsial/penuh), serta pencatatan pembayaran tagihan.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-nowrap">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="gap-1.5 whitespace-nowrap"
          >
            <Link href="/dashboard/suppliers">
              <Truck className="size-4 shrink-0" aria-hidden="true" />
              Kelola Supplier
            </Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={loading}
            className="gap-1.5 whitespace-nowrap"
          >
            <RefreshCw
              className={`size-4 shrink-0 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Muat Ulang
          </Button>
          <Button
            size="sm"
            onClick={openCreateDialog}
            className="gap-1.5 whitespace-nowrap"
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            Buat Pembelian
          </Button>
        </div>
      </div>

      {/* Ringkasan KPI Pembelian */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total Pembelian Bulan Ini</span>
            <ClipboardList className="size-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
            {formatCurrency(summary?.monthlyTotalAmount ?? 0)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            {formatNumber(summary?.monthlyPurchaseCount ?? 0)} transaksi bulan ini
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Total Pembelian Aktif</span>
            <PackageCheck className="size-4 text-primary" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
            {formatNumber(summary?.totalPurchaseCount ?? 0)} PO
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Tidak termasuk transaksi dibatalkan
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Pembelian Belum Lunas</span>
            <Wallet className="size-4 text-amber-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
            {formatNumber(summary?.unpaidPurchaseCount ?? 0)} PO
          </p>
          <p className="mt-1 text-xs text-amber-800 dark:text-amber-300 tabular-nums">
            Sisa tagihan: {formatCurrency(summary?.totalRemainingPayable ?? 0)}
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Supplier Aktif</span>
            <Truck className="size-4 text-emerald-700" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
            {formatNumber(summary?.activeSupplierCount ?? 0)} supplier
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Terdaftar untuk pengadaan bahan baku
          </p>
        </div>
      </section>

      {/* Filter & Pencarian Riwayat Pembelian */}
      <section className="rounded-xl border bg-card p-4 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-5">
            <Label
              htmlFor="purchase-search"
              className="text-xs font-medium text-muted-foreground"
            >
              Pencarian
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="purchase-search"
                placeholder="Cari nomor PO, supplier, atau produk..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5 sm:col-span-1 lg:col-span-4">
            <Label
              htmlFor="purchase-filter-supplier"
              className="text-xs font-medium text-muted-foreground"
            >
              Supplier
            </Label>
            <Select
              id="purchase-filter-supplier"
              aria-label="Filter supplier"
              value={supplierFilter}
              onChange={(e) => {
                setSupplierFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua Supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-1 lg:col-span-3">
            <Label
              htmlFor="purchase-filter-status"
              className="text-xs font-medium text-muted-foreground"
            >
              Status Pembelian
            </Label>
            <Select
              id="purchase-filter-status"
              aria-label="Filter status pembelian"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as PurchaseStatus | "");
                setPage(1);
              }}
            >
              <option value="">Semua Status</option>
              <option value="DRAFT">Draft</option>
              <option value="ORDERED">Dipesan (Ordered)</option>
              <option value="PARTIALLY_RECEIVED">Diterima Sebagian</option>
              <option value="RECEIVED">Diterima Penuh</option>
              <option value="CANCELLED">Dibatalkan</option>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
            <Label
              htmlFor="purchase-filter-payment"
              className="text-xs font-medium text-muted-foreground"
            >
              Status Pembayaran
            </Label>
            <Select
              id="purchase-filter-payment"
              aria-label="Filter status pembayaran"
              value={paymentStatusFilter}
              onChange={(e) => {
                setPaymentStatusFilter(
                  e.target.value as PurchasePaymentStatus | "",
                );
                setPage(1);
              }}
            >
              <option value="">Semua Pembayaran</option>
              <option value="UNPAID">Belum Dibayar</option>
              <option value="PARTIALLY_PAID">Dibayar Sebagian</option>
              <option value="PAID">Lunas</option>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-1 lg:col-span-3">
            <Label
              htmlFor="purchase-filter-start-date"
              className="text-xs font-medium text-muted-foreground"
            >
              Tanggal Mulai
            </Label>
            <Input
              id="purchase-filter-start-date"
              type="date"
              aria-label="Tanggal mulai"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-1 lg:col-span-3">
            <Label
              htmlFor="purchase-filter-end-date"
              className="text-xs font-medium text-muted-foreground"
            >
              Tanggal Akhir
            </Label>
            <Input
              id="purchase-filter-end-date"
              type="date"
              aria-label="Tanggal akhir"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          {hasActiveFilter ? (
            <div className="flex items-end justify-end sm:col-span-2 lg:col-span-2">
              <Button
                variant="outline"
                size="sm"
                onClick={resetFilters}
                className="h-9 w-full gap-1.5 text-xs whitespace-nowrap lg:w-auto"
              >
                <X className="size-3.5 shrink-0" aria-hidden="true" />
                Reset Filter
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      {error ? (
        <Alert variant="destructive">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>Gagal Memuat Data</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {/* Tabel Riwayat Pembelian */}
      <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/35">
                <TableHead>No. Pembelian & Tanggal</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Penerimaan Barang</TableHead>
                <TableHead className="text-right">Total & Tagihan</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Pembuat</TableHead>
                <TableHead className="text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <TableRow key={idx}>
                    <TableCell colSpan={7}>
                      <Skeleton className="h-10 w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : purchases.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    Belum ada data pembelian sesuai filter yang dipilih.
                  </TableCell>
                </TableRow>
              ) : (
                purchases.map((p) => {
                  const canEdit =
                    (p.status === "DRAFT" || p.status === "ORDERED") &&
                    p.receipts.length === 0;
                  const canOrder = p.status === "DRAFT";
                  const canReceive =
                    p.status === "ORDERED" ||
                    p.status === "PARTIALLY_RECEIVED";
                  const canPay =
                    p.status !== "CANCELLED" &&
                    p.paymentStatus !== "PAID" &&
                    p.remainingAmount > 0;
                  const canCancel =
                    (p.status === "DRAFT" || p.status === "ORDERED") &&
                    p.receipts.length === 0 &&
                    p.paidAmount <= 0;

                  return (
                    <TableRow key={p.id}>
                      <TableCell>
                        <p className="font-semibold text-foreground">
                          {p.purchaseNumber}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateOnly(p.purchaseDate)}
                        </p>
                      </TableCell>

                      <TableCell>
                        <p className="font-medium text-foreground">
                          {p.supplier.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {p.supplier.phone}
                        </p>
                      </TableCell>

                      <TableCell className="tabular-nums">
                        <p className="text-sm font-medium">
                          {formatNumber(p.totalReceivedQuantity)} /{" "}
                          {formatNumber(p.totalOrderedQuantity)} unit
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {p.items.length} produk · {p.receipts.length} penerimaan
                        </p>
                      </TableCell>

                      <TableCell className="text-right tabular-nums">
                        <p className="font-semibold text-foreground">
                          {formatCurrency(p.totalAmount)}
                        </p>
                        {p.remainingAmount > 0 && p.status !== "CANCELLED" ? (
                          <p className="text-xs text-amber-800 dark:text-amber-300">
                            Sisa: {formatCurrency(p.remainingAmount)}
                          </p>
                        ) : p.paymentStatus === "PAID" ? (
                          <p className="text-xs text-emerald-700">Lunas</p>
                        ) : null}
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <PurchaseStatusBadge status={p.status} />
                          {p.status !== "CANCELLED" ? (
                            <PurchasePaymentStatusBadge
                              status={p.paymentStatus}
                            />
                          ) : null}
                        </div>
                      </TableCell>

                      <TableCell className="text-xs text-muted-foreground">
                        {p.creator.name}
                      </TableCell>

                      <TableCell className="text-right">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Lihat Detail"
                            onClick={() => void openDetailDialog(p)}
                            className="size-8"
                          >
                            <Eye className="size-4" aria-hidden="true" />
                          </Button>

                          {canOrder ? (
                            <Button
                              variant="outline"
                              size="sm"
                              title="Tandai Dipesan (ORDERED)"
                              disabled={orderingId === p.id}
                              onClick={() => void handleMarkOrdered(p)}
                              className="h-8 gap-1 px-2 text-xs"
                            >
                              {orderingId === p.id ? (
                                <LoaderCircle className="size-3.5 animate-spin" />
                              ) : (
                                <Send className="size-3.5" />
                              )}
                              Order
                            </Button>
                          ) : null}

                          {canReceive ? (
                            <Button
                              size="sm"
                              title="Terima Barang"
                              onClick={() => openReceiveDialog(p)}
                              className="h-8 gap-1 px-2 text-xs"
                            >
                              <PackageCheck className="size-3.5" />
                              Terima
                            </Button>
                          ) : null}

                          {canPay ? (
                            <Button
                              variant="outline"
                              size="sm"
                              title="Catat Pembayaran"
                              onClick={() => openPayDialog(p)}
                              className="h-8 gap-1 px-2 text-xs"
                            >
                              <Wallet className="size-3.5" />
                              Bayar
                            </Button>
                          ) : null}

                          {canEdit ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Edit Pembelian"
                              onClick={() => openEditDialog(p)}
                              className="size-8"
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </Button>
                          ) : null}

                          {canCancel ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Batalkan Pembelian"
                              onClick={() => openCancelDialog(p)}
                              className="size-8 text-muted-foreground hover:text-destructive"
                            >
                              <Ban className="size-4" aria-hidden="true" />
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination */}
        {meta ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
            <span>
              Menampilkan {purchases.length} dari {formatNumber(meta.total)}{" "}
              pembelian (Halaman {meta.page} / {meta.totalPages})
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                disabled={meta.page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="h-8 gap-1 text-xs"
              >
                <ChevronLeft className="size-3.5" />
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={meta.page >= meta.totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
                className="h-8 gap-1 text-xs"
              >
                Berikutnya
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      {/* Dialog Buat / Edit Pembelian */}
      <PurchaseFormDialog
        key={`po-form-${editing?.id ?? "new"}-${formSession}`}
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        suppliers={suppliers}
        products={products}
        submitting={formSubmitting}
        error={formError}
        onCreate={handleCreatePurchase}
        onUpdate={handleUpdatePurchase}
      />

      {/* Dialog Detail Pembelian */}
      <PurchaseDetailDialog
        open={detailOpen}
        onOpenChange={setDetailOpen}
        purchase={detailTarget}
        onEdit={openEditDialog}
        onMarkOrdered={(p) => void handleMarkOrdered(p)}
        onReceive={openReceiveDialog}
        onPay={openPayDialog}
        onCancel={openCancelDialog}
      />

      {/* Dialog Penerimaan Barang */}
      <ReceiveGoodsDialog
        key={`po-receive-${receiveTarget?.id ?? "none"}-${receiveSession}`}
        open={receiveOpen}
        onOpenChange={setReceiveOpen}
        purchase={receiveTarget}
        submitting={receiveSubmitting}
        error={receiveError}
        onSubmit={handleReceiveSubmit}
      />

      {/* Dialog Pembayaran Pembelian */}
      <PurchasePaymentDialog
        key={`po-pay-${payTarget?.id ?? "none"}-${paySession}`}
        open={payOpen}
        onOpenChange={setPayOpen}
        purchase={payTarget}
        submitting={paySubmitting}
        error={payError}
        onSubmit={handlePaymentSubmit}
      />

      {/* Dialog Batalkan Pembelian */}
      <Dialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        size="sm"
        title={`Batalkan ${cancelTarget?.purchaseNumber ?? "Pembelian"}?`}
        description="Pembelian yang dibatalkan tidak akan menambah stok dan tidak dapat diterima."
      >
        <form onSubmit={handleCancelSubmit} className="space-y-4">
          {cancelError ? (
            <Alert variant="destructive">
              <AlertDescription>{cancelError}</AlertDescription>
            </Alert>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="cancel-reason">Alasan Pembatalan *</Label>
            <textarea
              id="cancel-reason"
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              disabled={cancelSubmitting}
              placeholder="Tuliskan alasan pembatalan pembelian..."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCancelOpen(false)}
              disabled={cancelSubmitting}
            >
              Tutup
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={cancelSubmitting}
            >
              {cancelSubmitting ? "Membatalkan..." : "Ya, Batalkan Pembelian"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
