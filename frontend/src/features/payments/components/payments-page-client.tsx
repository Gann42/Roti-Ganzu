"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CircleAlert,
  CreditCard,
  Plus,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useHasMounted } from "@/hooks/use-has-mounted";
import type {
  CreatePaymentInput,
  PaymentItem,
  PaymentListMeta,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  UpdatePaymentStatusInput,
} from "@/types/payment";
import {
  createPayment,
  deletePayment,
  listPayments,
  updatePaymentStatus,
} from "../api/payments-api";
import { PaymentFormDialog } from "./payment-form-dialog";
import { PaymentsFilter } from "./payments-filter";
import { PaymentsPagination } from "./payments-pagination";
import { PaymentStatusDialog } from "./payment-status-dialog";
import { PaymentsTable } from "./payments-table";

export function PaymentsPageClient() {
  const { user } = useAuth();
  const hasMounted = useHasMounted();

  const canManage = user?.role === "ADMIN" || user?.role === "CASHIER";
  const isAdmin = user?.role === "ADMIN";

  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [meta, setMeta] = useState<PaymentListMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });

  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebouncedValue(searchTerm, 350);
  const [methodFilter, setMethodFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [startDateFilter, setStartDateFilter] = useState("");
  const [endDateFilter, setEndDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [refreshKey, setRefreshKey] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Dialog states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [voidTargetPayment, setVoidTargetPayment] = useState<PaymentItem | null>(
    null,
  );
  const [isVoidDialogOpen, setIsVoidDialogOpen] = useState(false);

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
        const result = await listPayments({
          q: debouncedSearch.trim() || undefined,
          paymentMethod: (methodFilter as PaymentMethod) || undefined,
          paymentType: (typeFilter as PaymentType) || undefined,
          paymentStatus: (statusFilter as PaymentStatus) || undefined,
          startDate: startDateFilter || undefined,
          endDate: endDateFilter || undefined,
          page,
          pageSize,
        });

        if (!active) return;

        setPayments(result.payments);
        if (result.meta) {
          setMeta(result.meta);
        }
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar pembayaran.",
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
    methodFilter,
    typeFilter,
    statusFilter,
    startDateFilter,
    endDateFilter,
    page,
    pageSize,
    refreshKey,
  ]);

  const handleResetFilters = () => {
    setSearchTerm("");
    setMethodFilter("");
    setTypeFilter("");
    setStatusFilter("");
    setStartDateFilter("");
    setEndDateFilter("");
    setPage(1);
  };

  const handleCreateNew = () => {
    setIsFormOpen(true);
  };

  const handleVoidClick = (payment: PaymentItem) => {
    setVoidTargetPayment(payment);
    setIsVoidDialogOpen(true);
  };

  const handleDeleteClick = async (payment: PaymentItem) => {
    if (!confirm(`Hapus pembayaran ${payment.paymentCode}?`)) return;

    try {
      await deletePayment(payment.id);
      showToast(`Pembayaran ${payment.paymentCode} berhasil dihapus.`);
      refreshData();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Gagal menghapus pembayaran.");
    }
  };

  const handleFormSubmit = async (input: CreatePaymentInput) => {
    const created = await createPayment(input);
    showToast(`Pembayaran ${created.paymentCode} berhasil dicatat.`);
    refreshData();
  };

  const handleVoidSubmit = async (
    id: string,
    input: UpdatePaymentStatusInput,
  ) => {
    const updated = await updatePaymentStatus(id, input);
    showToast(
      `Pembayaran ${updated.paymentCode} berhasil dibatalkan (void).`,
    );
    refreshData();
  };

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-primary/20 bg-background px-4 py-3 shadow-lg dark:bg-card">
          <span className="size-2 rounded-full bg-emerald-500" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Manajemen Pembayaran
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Kelola transaksi pembayaran kasir, uang muka (deposit), dan pelunasan tamu.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setIsRefreshing(true);
              refreshData();
            }}
            disabled={isLoading || isRefreshing}
            className="h-9 gap-1.5"
            title="Muat Ulang"
          >
            <RefreshCw
              className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </Button>

          {canManage && (
            <Button
              type="button"
              onClick={handleCreateNew}
              className="h-9 gap-1.5"
            >
              <Plus className="size-4" />
              <span>Catat Pembayaran</span>
            </Button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <PaymentsFilter
        search={searchTerm}
        paymentMethod={methodFilter}
        paymentType={typeFilter}
        paymentStatus={statusFilter}
        startDate={startDateFilter}
        endDate={endDateFilter}
        onSearchChange={(v) => {
          setSearchTerm(v);
          setPage(1);
        }}
        onMethodChange={(v) => {
          setMethodFilter(v);
          setPage(1);
        }}
        onTypeChange={(v) => {
          setTypeFilter(v);
          setPage(1);
        }}
        onStatusChange={(v) => {
          setStatusFilter(v);
          setPage(1);
        }}
        onStartDateChange={(v) => {
          setStartDateFilter(v);
          setPage(1);
        }}
        onEndDateChange={(v) => {
          setEndDateFilter(v);
          setPage(1);
        }}
        onReset={handleResetFilters}
      />

      {/* Error State */}
      {errorMessage && (
        <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <CircleAlert className="size-5 shrink-0" />
          <div className="flex-1">
            <p className="font-semibold">Terjadi kesalahan</p>
            <p className="mt-0.5 text-xs">{errorMessage}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refreshData}
            className="shrink-0 text-xs"
          >
            Coba Lagi
          </Button>
        </div>
      )}

      {/* Content Area */}
      {isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : payments.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card p-12 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <CreditCard className="size-7" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-foreground">
            Tidak ada pembayaran ditemukan
          </h2>
          <p className="mt-1.5 max-w-sm text-xs text-muted-foreground">
            {searchTerm || methodFilter || typeFilter || statusFilter || startDateFilter || endDateFilter
              ? "Tidak ada transaksi pembayaran yang cocok dengan kriteria filter pencarian."
              : "Belum ada transaksi pembayaran yang dicatat."}
          </p>
          <div className="mt-5 flex gap-2">
            {(searchTerm || methodFilter || typeFilter || statusFilter || startDateFilter || endDateFilter) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResetFilters}
              >
                Reset Filter
              </Button>
            )}
            {canManage && (
              <Button type="button" size="sm" onClick={handleCreateNew}>
                Catat Pembayaran
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <PaymentsTable
            payments={payments}
            isAdmin={isAdmin}
            onVoidClick={handleVoidClick}
            onDeleteClick={handleDeleteClick}
          />

          <PaymentsPagination
            page={meta.page}
            pageSize={meta.pageSize}
            total={meta.total}
            totalPages={meta.totalPages}
            disabled={isLoading || isRefreshing}
            onPageChange={(newPage) => setPage(newPage)}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* Form Dialog for Record Payment */}
      <PaymentFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        onSubmit={handleFormSubmit}
      />

      {/* Void Payment Dialog */}
      <PaymentStatusDialog
        open={isVoidDialogOpen}
        payment={voidTargetPayment}
        onOpenChange={setIsVoidDialogOpen}
        onSubmit={handleVoidSubmit}
      />
    </div>
  );
}

