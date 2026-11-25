"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  LoaderCircle,
  Lock,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatDateTime, formatNumber } from "@/lib/format";
import type {
  BakeryActivityLogFiltersData,
  BakeryActivityLogItem,
  BakeryActivityLogMeta,
} from "@/types/bakery-activity-log";

import {
  getBakeryActivityLogById,
  getBakeryActivityLogFilters,
  listBakeryActivityLogs,
} from "../api/bakery-activity-logs-api";

const actionLabels: Record<string, string> = {
  LOGIN: "Login",
  LOGOUT: "Logout",
  CREATE_SALE: "Transaksi POS",
  CREATE_PRODUCT: "Tambah Produk",
  UPDATE_PRODUCT: "Edit Produk",
  DELETE_PRODUCT: "Hapus Produk",
  ACTIVATE_PRODUCT: "Aktifkan Produk",
  DEACTIVATE_PRODUCT: "Nonaktifkan Produk",
  CREATE_CATEGORY: "Tambah Kategori",
  UPDATE_CATEGORY: "Edit Kategori",
  DELETE_CATEGORY: "Hapus Kategori",
  ACTIVATE_CATEGORY: "Aktifkan Kategori",
  DEACTIVATE_CATEGORY: "Nonaktifkan Kategori",
  CREATE_SUPPLIER: "Tambah Supplier",
  UPDATE_SUPPLIER: "Edit Supplier",
  DELETE_SUPPLIER: "Hapus Supplier",
  ACTIVATE_SUPPLIER: "Aktifkan Supplier",
  DEACTIVATE_SUPPLIER: "Nonaktifkan Supplier",
  CREATE_PURCHASE: "Buat Pembelian",
  UPDATE_PURCHASE: "Ubah Pembelian",
  CANCEL_PURCHASE: "Batalkan Pembelian",
  RECEIVE_PURCHASE: "Terima Barang",
  RECORD_PURCHASE_PAYMENT: "Catat Pembayaran Pembelian",
  CREATE_RECIPE: "Buat Resep",
  UPDATE_RECIPE: "Ubah Resep",
  DELETE_RECIPE: "Hapus Resep",
  ACTIVATE_RECIPE: "Aktifkan Resep",
  DEACTIVATE_RECIPE: "Nonaktifkan Resep",
  CREATE_PRODUCTION: "Catat Produksi",
  STOCK_IN: "Stok Masuk",
  STOCK_OUT: "Stok Keluar",
  STOCK_ADJUSTMENT: "Penyesuaian Stok",
  STOCK_WASTE: "Waste / Kedaluwarsa",
  UPDATE_MIN_STOCK: "Ubah Minimum Stok",
  UPDATE_STORE_SETTING: "Ubah Identitas Toko",
  CREATE_USER: "Tambah Pengguna",
  UPDATE_USER: "Edit Pengguna",
  DELETE_USER: "Hapus Pengguna",
  ACTIVATE_USER: "Aktifkan Pengguna",
  DEACTIVATE_USER: "Nonaktifkan Pengguna",
  RESET_USER_PASSWORD: "Reset Password",
};

function formatActionLabel(action: string): string {
  return actionLabels[action] ?? action.replaceAll("_", " ");
}

function actionBadgeClass(action: string): string {
  if (action === "CREATE_SALE") {
    return "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
  }
  if (action.startsWith("STOCK_WASTE") || action.startsWith("DELETE_")) {
    return "border-destructive/35 bg-destructive/10 text-destructive";
  }
  if (action.startsWith("STOCK_") || action === "UPDATE_MIN_STOCK") {
    return "border-amber-600/35 bg-amber-500/15 text-amber-800 dark:text-amber-300";
  }
  if (action === "LOGIN" || action === "LOGOUT") {
    return "border-sky-600/30 bg-sky-500/10 text-sky-700 dark:text-sky-300";
  }
  return "border-primary/30 bg-primary/10 text-primary";
}

export function BakeryActivityLogsPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [userIdFilter, setUserIdFilter] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState<BakeryActivityLogItem[]>([]);
  const [meta, setMeta] = useState<BakeryActivityLogMeta | null>(null);
  const [filterOptions, setFilterOptions] =
    useState<BakeryActivityLogFiltersData>({ users: [], actions: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [detailLog, setDetailLog] = useState<BakeryActivityLogItem | null>(
    null,
  );
  const [detailOpen, setDetailOpen] = useState(false);
  const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;

    async function loadFilterOptions() {
      try {
        const res = await getBakeryActivityLogFilters();
        if (active) setFilterOptions(res);
      } catch {
        // Opsional
      }
    }

    void loadFilterOptions();

    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    let active = true;

    async function loadLogs() {
      try {
        const result = await listBakeryActivityLogs({
          q: debouncedSearch,
          userId: isAdmin ? userIdFilter || undefined : undefined,
          action: actionFilter || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          page,
          pageSize: 15,
        });

        if (!active) return;
        setLogs(result.logs);
        setMeta(result.meta);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          getApiErrorMessage(err, "Gagal memuat log aktivitas GANZU BAKERY."),
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadLogs();

    return () => {
      active = false;
    };
  }, [
    debouncedSearch,
    userIdFilter,
    actionFilter,
    startDate,
    endDate,
    page,
    isAdmin,
    refreshKey,
  ]);

  async function handleOpenDetail(log: BakeryActivityLogItem) {
    setLoadingDetailId(log.id);
    try {
      const fresh = await getBakeryActivityLogById(log.id);
      setDetailLog(fresh);
      setDetailOpen(true);
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal memuat detail aktivitas",
        description: getApiErrorMessage(
          err,
          "Detail log aktivitas tidak dapat dimuat.",
        ),
      });
    } finally {
      setLoadingDetailId(null);
    }
  }

  const hasFilters = Boolean(
    search || (isAdmin && userIdFilter) || actionFilter || startDate || endDate,
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            GANZU BAKERY · Audit &amp; Keamanan
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">
              Log Aktivitas Bakery
            </h2>
            <Badge variant="outline" className="gap-1 text-[11px]">
              <Lock className="size-3 text-primary" aria-hidden="true" />
              Baca Saja (Immutable)
            </Badge>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            {isAdmin
              ? "Rekam jejak seluruh aktivitas operasional dan administratif GANZU BAKERY (login/logout, produk, kategori, supplier, stok, transaksi POS, identitas toko, dan pengguna)."
              : "Riwayat aktivitas operasional Anda sendiri (login, logout, dan transaksi POS yang Anda proses)."}
          </p>
        </div>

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
      </header>

      {/* Filter Bar */}
      <div className="rounded-xl border bg-card p-4 shadow-xs">
        <div
          className={
            isAdmin
              ? "grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_170px_175px_145px_145px_auto]"
              : "grid gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_180px_150px_150px_auto]"
          }
        >
          <div className="space-y-1.5">
            <Label
              htmlFor="log-search"
              className="text-xs text-muted-foreground"
            >
              Cari aktivitas
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="log-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Deskripsi, jenis aktivitas, atau ID data..."
                className="pl-9"
              />
            </div>
          </div>

          {isAdmin ? (
            <div className="space-y-1.5">
              <Label
                htmlFor="log-user"
                className="text-xs text-muted-foreground"
              >
                Pengguna
              </Label>
              <Select
                id="log-user"
                value={userIdFilter}
                onChange={(e) => {
                  setUserIdFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Semua pengguna</option>
                {filterOptions.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.role === "ADMIN" ? "Admin" : "Kasir"})
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label
              htmlFor="log-action"
              className="text-xs text-muted-foreground"
            >
              Jenis aktivitas
            </Label>
            <Select
              id="log-action"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua aktivitas</option>
              {filterOptions.actions.map((act) => (
                <option key={act} value={act}>
                  {formatActionLabel(act)}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="log-start"
              className="text-xs text-muted-foreground"
            >
              Dari tanggal
            </Label>
            <Input
              id="log-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="log-end" className="text-xs text-muted-foreground">
              Sampai tanggal
            </Label>
            <Input
              id="log-end"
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
                setUserIdFilter("");
                setActionFilter("");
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
          <AlertTitle>Gagal memuat log aktivitas</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading && logs.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
            <History className="size-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-semibold">
            {hasFilters
              ? "Tidak ada log aktivitas yang cocok"
              : "Belum ada log aktivitas"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted-foreground">
            {hasFilters
              ? "Ubah filter tanggal, jenis aktivitas, atau kata kunci pencarian."
              : "Aktivitas sistem yang berhasil akan tercatat secara otomatis di sini."}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop & Tablet Table */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-xs md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Waktu</TableHead>
                  <TableHead>Pengguna &amp; Role</TableHead>
                  <TableHead>Jenis Aktivitas</TableHead>
                  <TableHead>Deskripsi</TableHead>
                  <TableHead>ID Data</TableHead>
                  <TableHead className="pr-5 text-right">Detail</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="pl-5 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                      {formatDateTime(log.createdAt)}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-xs font-medium text-foreground">
                          {log.user.name}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {log.user.role === "ADMIN" ? "Admin" : "Kasir"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={actionBadgeClass(log.action)}
                      >
                        {formatActionLabel(log.action)}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-md">
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {log.description ?? "—"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {log.entityId ? log.entityId.slice(0, 14) : "—"}
                      </span>
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        disabled={loadingDetailId === log.id}
                        onClick={() => handleOpenDetail(log)}
                      >
                        {loadingDetailId === log.id ? (
                          <LoaderCircle
                            className="size-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Eye className="size-3.5" aria-hidden="true" />
                        )}
                        Detail
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {logs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border bg-card p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-foreground">
                      {log.user.name}{" "}
                      <span className="font-normal text-muted-foreground">
                        ({log.user.role === "ADMIN" ? "Admin" : "Kasir"})
                      </span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatDateTime(log.createdAt)}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={actionBadgeClass(log.action)}
                  >
                    {formatActionLabel(log.action)}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {log.description ?? "—"}
                </p>
                <div className="mt-2.5 flex items-center justify-between border-t pt-2.5">
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {log.entity}
                    {log.entityId ? ` · ${log.entityId.slice(0, 12)}` : ""}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => handleOpenDetail(log)}
                  >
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
                Halaman {meta.page} dari {meta.totalPages} (
                {formatNumber(meta.total)} log)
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

      {/* Dialog Detail Aktivitas (Read-Only) */}
      {detailOpen && detailLog ? (
        <Dialog
          open
          onOpenChange={setDetailOpen}
          title="Detail Log Aktivitas"
          description="Rekaman audit bersifat permanen dan tidak dapat diubah atau dihapus."
          size="md"
        >
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl border bg-secondary/35 p-3.5">
              <div>
                <p className="text-[11px] text-muted-foreground">Pengguna</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {detailLog.user.name}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Role</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {detailLog.user.role === "ADMIN" ? "Admin" : "Kasir"}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">
                  Jenis Aktivitas
                </p>
                <Badge
                  variant="outline"
                  className={`mt-1 ${actionBadgeClass(detailLog.action)}`}
                >
                  {formatActionLabel(detailLog.action)}
                </Badge>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">
                  Waktu Aktivitas
                </p>
                <p className="mt-0.5 font-medium tabular-nums">
                  {formatDateTime(detailLog.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Entitas</p>
                <p className="mt-0.5 font-mono">{detailLog.entity}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">
                  ID Data Terkait
                </p>
                <p className="mt-0.5 break-all font-mono">
                  {detailLog.entityId ?? "—"}
                </p>
              </div>
            </div>

            <div className="rounded-xl border bg-card p-3.5">
              <p className="text-[11px] text-muted-foreground">
                Deskripsi Aktivitas
              </p>
              <p className="mt-1 leading-5 text-foreground">
                {detailLog.description ?? "Tidak ada deskripsi tambahan."}
              </p>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDetailOpen(false)}
              >
                Tutup
              </Button>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
