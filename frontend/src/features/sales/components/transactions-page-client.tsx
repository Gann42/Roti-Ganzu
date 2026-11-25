"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  CreditCard,
  LoaderCircle,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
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
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import type { PaymentMethod, SaleListMeta, SaleRecord } from "@/types/sale";

import { getSaleById, listSales } from "../api/sales-api";
import { ReceiptDialog } from "./receipt-dialog";

const methodBadgeStyles: Record<
  PaymentMethod,
  { label: string; className: string }
> = {
  CASH: {
    label: "Cash",
    className:
      "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  TRANSFER: {
    label: "Transfer",
    className: "border-sky-600/30 bg-sky-500/10 text-sky-700 dark:text-sky-300",
  },
  QRIS: {
    label: "QRIS",
    className: "border-primary/35 bg-primary/10 text-primary",
  },
  DEBIT: {
    label: "Debit",
    className:
      "border-amber-600/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
};

export function TransactionsPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [methodFilter, setMethodFilter] = useState<PaymentMethod | "">("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);

  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [meta, setMeta] = useState<SaleListMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const result = await listSales({
          q: debouncedSearch,
          paymentMethod: methodFilter || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          page,
          pageSize: 10,
        });

        if (!active) return;
        setSales(result.sales);
        setMeta(result.meta);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          getApiErrorMessage(err, "Gagal memuat riwayat transaksi penjualan."),
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [debouncedSearch, methodFilter, startDate, endDate, page, refreshKey]);

  async function handleOpenReceipt(sale: SaleRecord) {
    setLoadingReceiptId(sale.id);
    try {
      const fullDetail = await getSaleById(sale.id);
      setSelectedSale(fullDetail);
      setReceiptOpen(true);
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal memuat detail struk",
        description: getApiErrorMessage(
          err,
          "Detail transaksi tidak dapat dimuat.",
        ),
      });
    } finally {
      setLoadingReceiptId(null);
    }
  }

  const hasFilters = Boolean(search || methodFilter || startDate || endDate);
  const summary = meta?.summary ?? {
    totalTransactions: 0,
    totalRevenue: 0,
    totalItemsSold: 0,
    paymentBreakdown: [],
  };

  const topMethod = summary.paymentBreakdown
    .slice()
    .sort((a, b) => b.count - a.count)[0];

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            GANZU BAKERY · Penjualan
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">
              Riwayat Transaksi
            </h2>
            <Badge variant="outline" className="text-[11px]">
              {isAdmin ? "Semua Kasir · Admin" : "Transaksi Saya · Kasir"}
            </Badge>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            {isAdmin
              ? "Pantau seluruh transaksi penjualan GANZU BAKERY, filter berdasarkan tanggal dan metode pembayaran, serta cetak ulang struk."
              : "Lihat daftar transaksi yang Anda proses dan cetak ulang struk pembelian pelanggan."}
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
          <Button asChild size="sm">
            <Link href="/dashboard/pos">
              <ShoppingBag aria-hidden="true" />
              Buka POS Kasir
            </Link>
          </Button>
        </div>
      </header>

      {/* KPI Summary Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Receipt className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Total Transaksi</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.totalTransactions)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
            <CircleDollarSign className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-muted-foreground">
              Total Pendapatan
            </p>
            <p className="truncate text-lg font-semibold leading-tight tabular-nums">
              {formatCurrency(summary.totalRevenue)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
            <ShoppingBag className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Item Terjual</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.totalItemsSold)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-primary">
            {topMethod?.method === "CASH" ? (
              <Banknote className="size-4" aria-hidden="true" />
            ) : (
              <CreditCard className="size-4" aria-hidden="true" />
            )}
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">
              Metode Terbanyak
            </p>
            <p className="text-lg font-semibold leading-tight">
              {topMethod && topMethod.count > 0
                ? `${methodBadgeStyles[topMethod.method].label} (${topMethod.count})`
                : "—"}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="rounded-xl border bg-card p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_160px_150px_150px_auto]">
          <div className="space-y-1.5">
            <Label
              htmlFor="tx-search"
              className="text-xs text-muted-foreground"
            >
              Cari transaksi
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="tx-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="No. transaksi (GB-...), pelanggan, atau produk..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="tx-method"
              className="text-xs text-muted-foreground"
            >
              Metode bayar
            </Label>
            <Select
              id="tx-method"
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value as PaymentMethod | "");
                setPage(1);
              }}
            >
              <option value="">Semua metode</option>
              <option value="CASH">Cash</option>
              <option value="TRANSFER">Transfer Bank</option>
              <option value="QRIS">QRIS</option>
              <option value="DEBIT">Kartu Debit</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="tx-start"
              className="text-xs text-muted-foreground"
            >
              Dari tanggal
            </Label>
            <Input
              id="tx-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tx-end" className="text-xs text-muted-foreground">
              Sampai tanggal
            </Label>
            <Input
              id="tx-end"
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              className="w-full lg:w-auto"
              disabled={!hasFilters}
              onClick={() => {
                setSearch("");
                setMethodFilter("");
                setStartDate("");
                setEndDate("");
                setPage(1);
              }}
            >
              <X aria-hidden="true" />
              Reset
            </Button>
          </div>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat transaksi</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {/* Table / Empty State */}
      {loading && sales.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
      ) : sales.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
            <Receipt className="size-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-semibold">
            {hasFilters
              ? "Tidak ada transaksi yang cocok"
              : "Belum ada transaksi penjualan"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted-foreground">
            {hasFilters
              ? "Ubah filter tanggal, metode pembayaran, atau kata kunci pencarian."
              : "Mulai transaksi pertama melalui halaman POS Kasir GANZU BAKERY."}
          </p>
          {!hasFilters ? (
            <Button asChild size="sm" className="mt-4">
              <Link href="/dashboard/pos">
                <ShoppingBag aria-hidden="true" />
                Mulai Transaksi POS
              </Link>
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
                  <TableHead className="pl-5">No. Transaksi</TableHead>
                  <TableHead>Tanggal &amp; Waktu</TableHead>
                  <TableHead>Kasir / Pelanggan</TableHead>
                  <TableHead className="text-center">Item</TableHead>
                  <TableHead>Metode</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="pr-5 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.map((sale) => {
                  const badge = methodBadgeStyles[sale.paymentMethod];
                  return (
                    <TableRow key={sale.id}>
                      <TableCell className="pl-5">
                        <span className="font-mono text-xs font-semibold text-foreground">
                          {sale.invoiceNumber}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatDateTime(sale.soldAt)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col text-xs">
                          <span className="font-medium text-foreground">
                            {sale.cashier.name}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {sale.customerName
                              ? `Pelanggan: ${sale.customerName}`
                              : "Pelanggan umum"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        <Badge variant="secondary" className="tabular-nums">
                          {formatNumber(sale.totalQuantity)} pcs
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={badge.className}>
                          {badge.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatCurrency(sale.totalAmount)}
                      </TableCell>
                      <TableCell className="pr-5 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-xs"
                          disabled={loadingReceiptId === sale.id}
                          onClick={() => handleOpenReceipt(sale)}
                        >
                          {loadingReceiptId === sale.id ? (
                            <LoaderCircle
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Printer className="size-3.5" aria-hidden="true" />
                          )}
                          Detail &amp; Struk
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {sales.map((sale) => {
              const badge = methodBadgeStyles[sale.paymentMethod];
              return (
                <div
                  key={sale.id}
                  className="rounded-xl border bg-card p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-semibold text-foreground">
                        {sale.invoiceNumber}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDateTime(sale.soldAt)} · {sale.cashier.name}
                      </p>
                    </div>
                    <Badge variant="outline" className={badge.className}>
                      {badge.label}
                    </Badge>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t pt-3">
                    <div>
                      <p className="text-[11px] text-muted-foreground">
                        {formatNumber(sale.totalQuantity)} item
                      </p>
                      <p className="text-sm font-bold text-primary tabular-nums">
                        {formatCurrency(sale.totalAmount)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-xs"
                      disabled={loadingReceiptId === sale.id}
                      onClick={() => handleOpenReceipt(sale)}
                    >
                      <Printer className="size-3.5" aria-hidden="true" />
                      Struk
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 text-xs">
              <span className="text-muted-foreground">
                Halaman {meta.page} dari {meta.totalPages} ({meta.total}{" "}
                transaksi)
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

      <ReceiptDialog
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        sale={selectedSale}
      />
    </div>
  );
}
