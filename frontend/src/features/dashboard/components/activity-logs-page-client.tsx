"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  History,
  RotateCcw,
  Search,
  Shield,
  User,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { useAuth } from "@/features/auth";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useHasMounted } from "@/hooks/use-has-mounted";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { ActivityLogItem, ActivityLogMeta } from "@/types/dashboard";
import { listActivityLogs } from "../api/dashboard-api";

function getActionBadgeVariant(action: string) {
  if (action.includes("CREATE")) return "default";
  if (action.includes("CHECK_IN")) return "secondary";
  if (action.includes("CHECK_OUT")) return "outline";
  if (action.includes("DELETE") || action.includes("CANCEL")) return "destructive";
  return "secondary";
}

export function ActivityLogsPageClient() {
  const { user } = useAuth();
  const mounted = useHasMounted();
  const isAdmin = user?.role === "ADMIN";

  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [meta, setMeta] = useState<ActivityLogMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
    actions: [],
    entities: [],
  });

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 350);
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mounted || !isAdmin) return;

    let active = true;

    async function load() {
      try {
        const response = await listActivityLogs({
          q: debouncedSearch || undefined,
          action: actionFilter || undefined,
          entity: entityFilter || undefined,
          page,
          pageSize,
        });

        if (!active) return;
        setLogs(response.logs);
        setMeta(response.meta);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Gagal memuat log aktivitas sistem.",
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [mounted, isAdmin, debouncedSearch, actionFilter, entityFilter, page, pageSize]);

  const handleResetFilters = () => {
    setSearch("");
    setActionFilter("");
    setEntityFilter("");
    setPage(1);
  };

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertCircle className="size-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">Akses Terbatas (Admin Only)</h2>
          <p className="max-w-md text-xs text-muted-foreground">
            Halaman log audit aktivitas sistem hanya dapat diakses oleh Administrator GANZU BAKERY.
            Kasir dapat menggunakan modul operasional POS Kasir, katalog produk, dan stok toko.
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="gap-2">
          <Link href="/dashboard">
            <ArrowLeft className="size-4" />
            Kembali ke Dashboard
          </Link>
        </Button>
      </div>
    );
  }

  const hasFilters = Boolean(search.trim() || actionFilter || entityFilter);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Log Aktivitas & Audit Sistem
            </h1>
            <Badge variant="outline" className="gap-1 font-mono text-[11px]">
              <Shield className="size-3 text-primary" />
              Admin
            </Badge>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Riwayat seluruh aksi operasional, perubahan status, transaksi keuangan, dan login staf.
          </p>
        </div>

        <Button asChild variant="outline" size="sm" className="gap-1.5 self-start sm:self-auto">
          <Link href="/dashboard">
            <ArrowLeft className="size-4" />
            Kembali ke Ringkasan
          </Link>
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Cari deskripsi, aksi, atau nama staf..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>

          <div>
            <Select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter berdasarkan Aksi"
            >
              <option value="">-- Semua Aksi --</option>
              {meta.actions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Select
              value={entityFilter}
              onChange={(e) => {
                setEntityFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter berdasarkan Entitas"
            >
              <option value="">-- Semua Entitas --</option>
              {meta.entities.map((ent) => (
                <option key={ent} value={ent}>
                  {ent.toUpperCase()}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex items-center gap-2">
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="size-3.5" />
                Reset Filter
              </Button>
            )}
          </div>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Terjadi Kesalahan</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {/* Table / List */}
      <div className="rounded-2xl border bg-card shadow-sm overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <History className="size-8 text-muted-foreground" />
            <h3 className="text-sm font-semibold">Tidak Ada Log Aktivitas</h3>
            <p className="text-xs text-muted-foreground">
              {hasFilters
                ? "Tidak ada data yang cocok dengan kriteria filter pencarian."
                : "Belum ada log aktivitas yang tercatat di database."}
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader className="bg-muted/40">
              <TableRow>
                <TableHead className="pl-5">Waktu (WIB)</TableHead>
                <TableHead>Aksi</TableHead>
                <TableHead>Entitas</TableHead>
                <TableHead className="w-1/2">Deskripsi</TableHead>
                <TableHead className="pr-5">Petugas</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="pl-5 text-xs font-mono text-muted-foreground whitespace-nowrap">
                    {formatDateTime(log.createdAt)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={getActionBadgeVariant(log.action)}
                      className="text-[10px] px-1.5 py-0 whitespace-nowrap"
                    >
                      {log.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs font-medium uppercase text-muted-foreground">
                    {log.entity}
                  </TableCell>
                  <TableCell className="text-xs text-foreground leading-relaxed">
                    {log.description || "-"}
                  </TableCell>
                  <TableCell className="pr-5">
                    <div className="flex items-center gap-1.5 text-xs">
                      <User className="size-3 text-muted-foreground" />
                      <span className="font-medium text-foreground whitespace-nowrap">
                        {log.user.name}
                      </span>
                      <span className="rounded bg-muted px-1 py-0.2 text-[10px] font-mono text-muted-foreground">
                        {log.user.role}
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Pagination */}
      {!loading && logs.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-muted-foreground">
            Menampilkan {formatNumber((page - 1) * pageSize + 1)}–
            {formatNumber(Math.min(page * pageSize, meta.total))} dari{" "}
            {formatNumber(meta.total)} log aktivitas
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">Baris:</span>
              <Select
                value={String(pageSize)}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 w-20 text-xs"
              >
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
              </Select>
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="size-8 p-0"
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="px-2 text-xs text-muted-foreground">
                {page} / {Math.max(1, meta.totalPages)}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                disabled={page >= meta.totalPages}
                className="size-8 p-0"
                aria-label="Halaman berikutnya"
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
