"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  FileClock,
  FileText,
  Plus,
  Receipt,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useHasMounted } from "@/hooks/use-has-mounted";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { CreateInvoiceInput, InvoiceSummaryItem } from "@/types/invoice";
import type { PaginationMeta } from "@/types/reservation";
import { createInvoice, listInvoices } from "../api/invoices-api";
import { CreateInvoiceDialog } from "./create-invoice-dialog";
import { InvoicesFilter } from "./invoices-filter";
import { InvoicesPagination } from "./invoices-pagination";
import { InvoicesTable } from "./invoices-table";

export function InvoicesPageClient() {
  const { user } = useAuth();
  const hasMounted = useHasMounted();
  const router = useRouter();

  const canManage = user?.role === "ADMIN" || user?.role === "CASHIER";

  const [invoices, setInvoices] = useState<InvoiceSummaryItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });

  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebouncedValue(searchTerm, 350);
  const [startDateFilter, setStartDateFilter] = useState("");
  const [endDateFilter, setEndDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [refreshKey, setRefreshKey] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Dialog state
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const showToast = (message: string) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const refreshData = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!hasMounted) return;

    let active = true;

    async function load() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response = await listInvoices({
          q: debouncedSearch || undefined,
          startDate: startDateFilter || undefined,
          endDate: endDateFilter || undefined,
          page,
          pageSize,
        });

        if (!active) return;
        setInvoices(response.invoices);
        if (response.meta) {
          setMeta(response.meta);
        }
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : "Gagal memuat daftar invoice.",
        );
      } finally {
        if (active) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [
    hasMounted,
    debouncedSearch,
    startDateFilter,
    endDateFilter,
    page,
    pageSize,
    refreshKey,
  ]);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    refreshData();
  };

  const handleResetFilter = () => {
    setSearchTerm("");
    setStartDateFilter("");
    setEndDateFilter("");
    setPage(1);
  };

  const handleCreateInvoice = async (input: CreateInvoiceInput) => {
    const created = await createInvoice(input);
    showToast(`Invoice ${created.invoiceNumber} berhasil diterbitkan.`);
    refreshData();
    // Arahkan langsung ke halaman detail invoice yang baru diterbitkan
    router.push(`/dashboard/invoices/${created.id}`);
  };

  // Kalkulasi statistik dari data invoice yang tampil
  const totalBilled = invoices.reduce(
    (sum, inv) => sum + Number(inv.totalAmount),
    0,
  );
  const settledCount = invoices.filter(
    (inv) => Number(inv.reservation.remainingAmount) <= 0,
  ).length;
  const pendingCount = invoices.length - settledCount;

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-medium text-white shadow-lg animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Manajemen Invoice</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Terbitkan, pantau, dan cetak dokumen invoice resmi reservasi tamu Pohon Inn.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleManualRefresh}
            disabled={isLoading || isRefreshing}
            className="gap-2"
          >
            <RefreshCw
              className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            Segarkan
          </Button>

          {canManage && (
            <Button
              size="sm"
              onClick={() => setIsCreateOpen(true)}
              className="gap-2 shadow-sm"
            >
              <Plus className="size-4" />
              Terbitkan Invoice
            </Button>
          )}
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Total Invoice Terbit
            </span>
            <FileText className="size-4 text-primary" />
          </div>
          <div className="mt-2 text-2xl font-bold">
            {formatNumber(meta.total)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Tercatat di sistem database
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Total Tagihan Terbit
            </span>
            <Receipt className="size-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-xl font-bold font-mono">
            {formatCurrency(totalBilled)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Akumulasi halaman ini
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Invoice Lunas
            </span>
            <FileCheck2 className="size-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-600">
            {formatNumber(settledCount)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Tagihan sudah dibayar penuh
          </p>
        </div>

        <div className="rounded-xl border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Invoice Belum Lunas
            </span>
            <FileClock className="size-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-600">
            {formatNumber(pendingCount)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Masih memiliki sisa tagihan
          </p>
        </div>
      </div>

      {/* Filter Section */}
      <InvoicesFilter
        search={searchTerm}
        startDate={startDateFilter}
        endDate={endDateFilter}
        onSearchChange={(val) => {
          setSearchTerm(val);
          setPage(1);
        }}
        onStartDateChange={(val) => {
          setStartDateFilter(val);
          setPage(1);
        }}
        onEndDateChange={(val) => {
          setEndDateFilter(val);
          setPage(1);
        }}
        onReset={handleResetFilter}
      />

      {/* Error state */}
      {errorMessage && (
        <div className="flex items-start gap-2.5 rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-xs text-destructive">
          <AlertCircle className="size-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Terjadi Kesalahan</p>
            <p>{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Table / List View */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : invoices.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed bg-card/50 py-16 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Receipt className="size-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">Belum Ada Dokumen Invoice</h3>
            <p className="text-xs text-muted-foreground max-w-sm">
              {searchTerm || startDateFilter || endDateFilter
                ? "Tidak ada invoice yang sesuai dengan kriteria filter pencarian."
                : "Belum ada invoice yang diterbitkan untuk reservasi hotel."}
            </p>
          </div>
          {canManage && !searchTerm && !startDateFilter && (
            <Button
              size="sm"
              onClick={() => setIsCreateOpen(true)}
              className="mt-2 gap-1.5"
            >
              <Plus className="size-4" />
              Terbitkan Invoice Baru
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <InvoicesTable invoices={invoices} />
          <InvoicesPagination
            page={meta.page}
            pageSize={meta.pageSize}
            total={meta.total}
            totalPages={meta.totalPages}
            disabled={isLoading}
            onPageChange={setPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Dialog Terbitkan Invoice */}
      <CreateInvoiceDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onSubmit={handleCreateInvoice}
      />
    </div>
  );
}

