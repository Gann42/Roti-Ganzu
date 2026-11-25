"use client";

import { useCallback, useEffect, useState } from "react";
import { CircleAlert, LogOut, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useHasMounted } from "@/hooks/use-has-mounted";
import { getApiErrorMessage } from "@/lib/api-error";
import type {
  CheckInOutMeta,
  CheckInOutReservation,
} from "@/types/check-in-out";
import { listCheckOut } from "../api/check-in-out-api";
import { CheckOutBillingDialog } from "./check-out-billing-dialog";
import { CheckOutConfirmDialog } from "./check-out-confirm-dialog";
import { CheckOutFilters } from "./check-out-filters";
import { CheckInOutPagination } from "./check-in-out-pagination";
import { CheckOutTable } from "./check-out-table";

const defaultMeta: CheckInOutMeta = {
  page: 1,
  pageSize: 10,
  total: 0,
  totalPages: 1,
};

export function CheckOutPageClient() {
  const { toast } = useToast();
  const hasMounted = useHasMounted();

  const [reservations, setReservations] = useState<CheckInOutReservation[]>(
    [],
  );
  const [meta, setMeta] = useState<CheckInOutMeta>(defaultMeta);

  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebouncedValue(searchTerm, 350);
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [refreshKey, setRefreshKey] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [billingTarget, setBillingTarget] =
    useState<CheckInOutReservation | null>(null);
  const [isBillingOpen, setIsBillingOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] =
    useState<CheckInOutReservation | null>(null);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  const refreshData = useCallback(() => {
    setRefreshKey((key) => key + 1);
  }, []);

  useEffect(() => {
    if (!hasMounted) return;

    let active = true;

    async function load() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const result = await listCheckOut({
          q: debouncedSearch.trim() || undefined,
          date: dateFilter || undefined,
          page,
          pageSize,
        });

        if (!active) return;

        setReservations(result.reservations);
        if (result.meta) {
          setMeta(result.meta);
        }
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          getApiErrorMessage(error, "Gagal memuat daftar tamu in-house."),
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
    dateFilter,
    page,
    pageSize,
    refreshKey,
  ]);

  const handleResetFilters = () => {
    setSearchTerm("");
    setDateFilter("");
    setPage(1);
  };

  const handleDetail = (reservation: CheckInOutReservation) => {
    setBillingTarget(reservation);
    setIsBillingOpen(true);
  };

  const handleProcess = (reservation: CheckInOutReservation) => {
    setConfirmTarget(reservation);
    setIsConfirmOpen(true);
  };

  const handleCheckOutSuccess = (updated: CheckInOutReservation) => {
    toast({
      title: "Check-out berhasil",
      description: `Reservasi ${updated.reservationCode} atas nama ${updated.guest.fullName} selesai. Kamar ${updated.room.roomNumber} kini berstatus ${updated.room.status}.`,
      variant: "success",
    });
    refreshData();
  };

  const hasActiveFilters = Boolean(searchTerm.trim() || dateFilter);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Check-Out Tamu
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Daftar tamu yang sedang menginap beserta status pembayaran dan
            biaya tambahan.
            {meta.total > 0 ? (
              <span className="ml-1 font-medium text-foreground">
                {meta.total} tamu in-house.
              </span>
            ) : null}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setIsRefreshing(true);
            refreshData();
          }}
          disabled={isLoading || isRefreshing}
          className="h-9 w-fit gap-1.5"
          title="Muat Ulang"
        >
          <RefreshCw
            className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Refresh</span>
        </Button>
      </div>

      <CheckOutFilters
        search={searchTerm}
        date={dateFilter}
        onSearchChange={(value) => {
          setSearchTerm(value);
          setPage(1);
        }}
        onDateChange={(value) => {
          setDateFilter(value);
          setPage(1);
        }}
        onReset={handleResetFilters}
      />

      {errorMessage ? (
        <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <CircleAlert className="size-5 shrink-0" aria-hidden="true" />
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
      ) : null}

      {isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      ) : errorMessage ? null : reservations.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed bg-card p-12 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <LogOut className="size-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-foreground">
            Tidak ada tamu yang sedang menginap
          </h2>
          <p className="mt-1.5 max-w-sm text-xs text-muted-foreground">
            {hasActiveFilters
              ? "Tidak ada tamu in-house yang cocok dengan kriteria pencarian atau tanggal check-out yang dipilih."
              : "Belum ada reservasi berstatus CHECKED_IN yang siap check-out."}
          </p>
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
              className="mt-5"
            >
              Reset Filter
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <CheckOutTable
            reservations={reservations}
            processingId={null}
            onDetail={handleDetail}
            onProcess={handleProcess}
          />

          <CheckInOutPagination
            page={meta.page}
            pageSize={meta.pageSize}
            total={meta.total}
            totalPages={meta.totalPages}
            label="tamu in-house"
            idPrefix="check-out"
            disabled={isLoading || isRefreshing}
            onPageChange={(nextPage) => setPage(nextPage)}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      )}

      <CheckOutBillingDialog
        open={isBillingOpen}
        reservation={billingTarget}
        onOpenChange={setIsBillingOpen}
      />

      <CheckOutConfirmDialog
        open={isConfirmOpen}
        reservation={confirmTarget}
        onOpenChange={setIsConfirmOpen}
        onSuccess={handleCheckOutSuccess}
      />
    </div>
  );
}
