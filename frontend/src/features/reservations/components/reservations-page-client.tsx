"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  CircleAlert,
  Plus,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useHasMounted } from "@/hooks/use-has-mounted";
import type {
  CreateReservationInput,
  ReservationItem,
  ReservationListMeta,
  ReservationStatus,
  UpdateReservationInput,
  UpdateReservationStatusInput,
} from "@/types/reservation";
import {
  createReservation,
  deleteReservation,
  listReservations,
  updateReservation,
  updateReservationStatus,
} from "../api/reservations-api";
import { DeleteReservationDialog } from "./delete-reservation-dialog";
import { ReservationFormDialog } from "./reservation-form-dialog";
import { ReservationsFilter } from "./reservations-filter";
import { ReservationsPagination } from "./reservations-pagination";
import { ReservationStatusDialog } from "./reservation-status-dialog";
import { ReservationsTable } from "./reservations-table";

export function ReservationsPageClient() {
  const { user } = useAuth();
  const hasMounted = useHasMounted();

  const canManage = user?.role === "ADMIN" || user?.role === "CASHIER";
  const isAdmin = user?.role === "ADMIN";

  const [reservations, setReservations] = useState<ReservationItem[]>([]);
  const [meta, setMeta] = useState<ReservationListMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });

  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebouncedValue(searchTerm, 350);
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
  const [editingReservation, setEditingReservation] =
    useState<ReservationItem | null>(null);

  const [isStatusDialogOpen, setIsStatusDialogOpen] = useState(false);
  const [statusTargetReservation, setStatusTargetReservation] =
    useState<ReservationItem | null>(null);

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deletingReservation, setDeletingReservation] =
    useState<ReservationItem | null>(null);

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
        const result = await listReservations({
          q: debouncedSearch.trim() || undefined,
          status: (statusFilter as ReservationStatus) || undefined,
          startDate: startDateFilter || undefined,
          endDate: endDateFilter || undefined,
          page,
          pageSize,
        });

        if (!active) return;

        setReservations(result.reservations);
        if (result.meta) {
          setMeta(result.meta);
        }
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Gagal memuat daftar reservasi.",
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
    statusFilter,
    startDateFilter,
    endDateFilter,
    page,
    pageSize,
    refreshKey,
  ]);

  const handleResetFilters = () => {
    setSearchTerm("");
    setStatusFilter("");
    setStartDateFilter("");
    setEndDateFilter("");
    setPage(1);
  };

  const handleCreateNew = () => {
    setEditingReservation(null);
    setIsFormOpen(true);
  };

  const handleEdit = (item: ReservationItem) => {
    setEditingReservation(item);
    setIsFormOpen(true);
  };

  const handleStatusChangeClick = (item: ReservationItem) => {
    setStatusTargetReservation(item);
    setIsStatusDialogOpen(true);
  };

  const handleDeleteClick = (item: ReservationItem) => {
    setDeletingReservation(item);
    setIsDeleteDialogOpen(true);
  };

  const handleFormSubmit = async (
    input: CreateReservationInput | UpdateReservationInput,
  ) => {
    if (editingReservation) {
      await updateReservation(
        editingReservation.id,
        input as UpdateReservationInput,
      );
      showToast(
        `Reservasi ${editingReservation.reservationCode} berhasil diperbarui.`,
      );
    } else {
      const created = await createReservation(input as CreateReservationInput);
      showToast(`Reservasi ${created.reservationCode} berhasil dibuat.`);
    }
    refreshData();
  };

  const handleStatusSubmit = async (
    id: string,
    input: UpdateReservationStatusInput,
  ) => {
    const updated = await updateReservationStatus(id, input);
    showToast(
      `Status reservasi ${updated.reservationCode} diubah menjadi ${input.status}.`,
    );
    refreshData();
  };

  const handleDeleteConfirm = async (id: string) => {
    const deleted = await deleteReservation(id);
    showToast(`Reservasi ${deleted.reservationCode} berhasil dihapus.`);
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
            Manajemen Reservasi
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Kelola data pemesanan kamar, jadwal menginap tamu, dan status reservasi.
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
              <span>Tambah Reservasi</span>
            </Button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <ReservationsFilter
        search={searchTerm}
        status={statusFilter}
        startDate={startDateFilter}
        endDate={endDateFilter}
        onSearchChange={(v) => {
          setSearchTerm(v);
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
      ) : reservations.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card p-12 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <CalendarDays className="size-7" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-foreground">
            Tidak ada reservasi ditemukan
          </h2>
          <p className="mt-1.5 max-w-sm text-xs text-muted-foreground">
            {searchTerm || statusFilter || startDateFilter || endDateFilter
              ? "Tidak ada data reservasi yang cocok dengan kriteria filter pencarian."
              : "Belum ada reservasi kamar. Mulai tambahkan pemesanan baru."}
          </p>
          <div className="mt-5 flex gap-2">
            {(searchTerm || statusFilter || startDateFilter || endDateFilter) && (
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
                Tambah Reservasi
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <ReservationsTable
            reservations={reservations}
            canManage={canManage}
            isAdmin={isAdmin}
            onEdit={handleEdit}
            onStatusChange={handleStatusChangeClick}
            onDelete={handleDeleteClick}
          />

          <ReservationsPagination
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

      {/* Form Dialog for Create & Edit */}
      <ReservationFormDialog
        open={isFormOpen}
        reservation={editingReservation}
        onOpenChange={setIsFormOpen}
        onSubmit={handleFormSubmit}
      />

      {/* Status Change Dialog */}
      <ReservationStatusDialog
        open={isStatusDialogOpen}
        reservation={statusTargetReservation}
        onOpenChange={setIsStatusDialogOpen}
        onSubmit={handleStatusSubmit}
      />

      {/* Delete Confirmation Dialog */}
      <DeleteReservationDialog
        open={isDeleteDialogOpen}
        reservation={deletingReservation}
        onOpenChange={setIsDeleteDialogOpen}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
