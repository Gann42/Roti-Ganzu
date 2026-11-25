"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BedDouble,
  BrushCleaning,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  CreditCard,
  DoorOpen,
  LogIn,
  Plus,
  RefreshCw,
  Shield,
  TrendingUp,
  Users,
  Wrench,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { ReservationStatusBadge } from "@/features/reservations/components/reservation-status-badge";
import { ROOM_STATUS_VALUES, roomStatusOptions } from "@/features/rooms/room-status";
import { useHasMounted } from "@/hooks/use-has-mounted";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateOnly, formatNumber } from "@/lib/format";
import type { DashboardData } from "@/types/dashboard";
import { fetchDashboard } from "../api/dashboard-api";
import { ActivityLogsFeed } from "./activity-logs-feed";
import { DashboardTrendChart } from "./dashboard-trend-chart";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export function DashboardOverview() {
  const { user } = useAuth();
  const mounted = useHasMounted();

  const [days, setDays] = useState<number>(14);
  const [refreshKey, setRefreshKey] = useState(0);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = user?.role === "ADMIN";

  useEffect(() => {
    if (!mounted) return;

    let active = true;

    async function load() {
      try {
        const result = await fetchDashboard(days);
        if (!active) return;
        setData(result);
      } catch (err) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            err,
            "Gagal memuat data ringkasan dashboard. Pastikan backend aktif.",
          ),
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
  }, [mounted, days, refreshKey]);

  const todayFormatted = mounted
    ? new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date())
    : "";

  return (
    <div className="space-y-6">
      {/* Hero Welcome Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary to-emerald-900 px-6 py-7 text-primary-foreground shadow-sm sm:px-8 sm:py-8">
        <div
          className="pointer-events-none absolute -right-10 -top-16 size-56 rounded-full border border-white/10 bg-white/5"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-20 right-24 size-52 rounded-full border border-white/10"
          aria-hidden="true"
        />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-foreground/70">
                {todayFormatted || "Dashboard"}
              </span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium tracking-wide">
                {isAdmin ? "Administrator" : "Resepsionis"}
              </span>
            </div>

            <h2 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              {greeting()}, {user?.name.split(" ")[0] ?? "Pengguna"}.
            </h2>

            <p className="max-w-xl text-xs sm:text-sm leading-relaxed text-primary-foreground/80">
              Sistem Manajemen Hotel Pohon Inn. Pantau ketersediaan kamar, antrean check-in, tamu in-house, dan statistik operasional secara real-time.
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="secondary" size="sm" className="gap-1.5 shadow-sm">
              <Link href="/dashboard/check-in">
                <LogIn className="size-4" />
                Check-In
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-white/25 bg-white/10 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground gap-1.5"
            >
              <Link href="/dashboard/check-out">
                <DoorOpen className="size-4" />
                Check-Out
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-white/25 bg-white/10 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground gap-1.5"
            >
              <Link href="/dashboard/reservations">
                <CalendarDays className="size-4" />
                Reservasi
              </Link>
            </Button>
            {isAdmin && (
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-white/25 bg-white/10 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground gap-1.5"
              >
                <Link href="/dashboard/rooms/create">
                  <Plus className="size-4" />
                  Kamar
                </Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Period Selector & Refresh */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Periode Analisis:
          </span>
          <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setLoading(true);
                  setDays(d);
                }}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  days === d
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {d} Hari
              </button>
            ))}
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setLoading(true);
            setRefreshKey((k) => k + 1);
          }}
          disabled={loading}
          className="gap-1.5 self-start sm:self-auto text-xs text-muted-foreground hover:text-foreground"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          Segarkan Data
        </Button>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal Memuat Ringkasan</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {/* 1. Metric Stat Cards: Status Kamar */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Status Kamar Fisik
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
          {/* Total Kamar */}
          <Card className="gap-3 py-4 shadow-sm">
            <CardContent className="flex items-start justify-between gap-2 px-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Total Kamar</p>
                {loading || !data ? (
                  <Skeleton className="mt-2 h-7 w-12" />
                ) : (
                  <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                    {formatNumber(data.stats.totalRooms)}
                  </p>
                )}
              </div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <BedDouble className="size-4" />
              </span>
            </CardContent>
          </Card>

          {/* Tersedia */}
          <Card className="gap-3 py-4 shadow-sm">
            <CardContent className="flex items-start justify-between gap-2 px-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Tersedia</p>
                {loading || !data ? (
                  <Skeleton className="mt-2 h-7 w-12" />
                ) : (
                  <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatNumber(data.stats.availableRooms)}
                  </p>
                )}
              </div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-4" />
              </span>
            </CardContent>
          </Card>

          {/* Terisi */}
          <Card className="gap-3 py-4 shadow-sm">
            <CardContent className="flex items-start justify-between gap-2 px-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Terisi (Occupied)</p>
                {loading || !data ? (
                  <Skeleton className="mt-2 h-7 w-12" />
                ) : (
                  <p className="mt-1 text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {formatNumber(data.stats.occupiedRooms)}
                  </p>
                )}
              </div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Users className="size-4" />
              </span>
            </CardContent>
          </Card>

          {/* Dibersihkan */}
          <Card className="gap-3 py-4 shadow-sm">
            <CardContent className="flex items-start justify-between gap-2 px-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Dibersihkan</p>
                {loading || !data ? (
                  <Skeleton className="mt-2 h-7 w-12" />
                ) : (
                  <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    {formatNumber(data.stats.cleaningRooms)}
                  </p>
                )}
              </div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <BrushCleaning className="size-4" />
              </span>
            </CardContent>
          </Card>

          {/* Perawatan */}
          <Card className="gap-3 py-4 shadow-sm">
            <CardContent className="flex items-start justify-between gap-2 px-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Perawatan</p>
                {loading || !data ? (
                  <Skeleton className="mt-2 h-7 w-12" />
                ) : (
                  <p className="mt-1 text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    {formatNumber(data.stats.maintenanceRooms)}
                  </p>
                )}
              </div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <Wrench className="size-4" />
              </span>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 2. Metric Stat Cards: Reservasi, Tamu, & Operasional */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Operasional Tamu & Reservasi
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 sm:gap-4">
          {/* Tamu In-House */}
          <Card className="py-4 shadow-sm border-l-4 border-l-blue-600">
            <CardContent className="flex items-start justify-between gap-2 px-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Tamu In-House</p>
                {loading || !data ? (
                  <Skeleton className="mt-2 h-7 w-12" />
                ) : (
                  <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                    {formatNumber(data.stats.inHouseGuests)}{" "}
                    <span className="text-xs font-normal text-muted-foreground">orang</span>
                  </p>
                )}
                <Link
                  href="/dashboard/check-out"
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                >
                  Lihat tamu menginap <ArrowRight className="size-3" />
                </Link>
              </div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
                <Users className="size-4" />
              </span>
            </CardContent>
          </Card>

          {/* Reservasi Check-in Hari Ini */}
          <Card className="py-4 shadow-sm border-l-4 border-l-emerald-600">
            <CardContent className="flex items-start justify-between gap-2 px-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Check-in Hari Ini</p>
                {loading || !data ? (
                  <Skeleton className="mt-2 h-7 w-12" />
                ) : (
                  <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                    {formatNumber(data.stats.todayReservations)}{" "}
                    <span className="text-xs font-normal text-muted-foreground">pesanan</span>
                  </p>
                )}
                <Link
                  href="/dashboard/check-in"
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                >
                  Proses antrean check-in <ArrowRight className="size-3" />
                </Link>
              </div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
                <LogIn className="size-4" />
              </span>
            </CardContent>
          </Card>

          {/* Total Reservasi */}
          <Card className="py-4 shadow-sm">
            <CardContent className="flex items-start justify-between gap-2 px-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Total Reservasi</p>
                {loading || !data ? (
                  <Skeleton className="mt-2 h-7 w-12" />
                ) : (
                  <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                    {formatNumber(data.stats.totalReservations)}
                  </p>
                )}
                <Link
                  href="/dashboard/reservations"
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:underline"
                >
                  Semua reservasi <ArrowRight className="size-3" />
                </Link>
              </div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-foreground">
                <CalendarDays className="size-4" />
              </span>
            </CardContent>
          </Card>

          {/* Transaksi Pembayaran */}
          <Card className="py-4 shadow-sm">
            <CardContent className="flex items-start justify-between gap-2 px-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Transaksi Pembayaran</p>
                {loading || !data ? (
                  <Skeleton className="mt-2 h-7 w-12" />
                ) : (
                  <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                    {formatNumber(data.stats.recordedPayments)}
                  </p>
                )}
                <Link
                  href="/dashboard/payments"
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:underline"
                >
                  Riwayat pembayaran <ArrowRight className="size-3" />
                </Link>
              </div>
              <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-foreground">
                <CreditCard className="size-4" />
              </span>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 3. Finansial & Pendapatan (KHUSUS ADMIN) */}
      {isAdmin && data?.revenue && (
        <section className="space-y-2">
          <div className="flex items-center gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Statistik Keuangan & Pendapatan
            </h3>
            <Badge variant="outline" className="text-[10px] gap-1 font-mono">
              <Shield className="size-2.5 text-primary" />
              Admin View
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            <Card className="py-4 shadow-sm border-l-4 border-l-emerald-600 bg-emerald-500/5">
              <CardContent className="flex items-start justify-between gap-2 px-5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Pendapatan Hari Ini
                  </p>
                  <p className="mt-1 font-mono text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(data.revenue.today)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Transaksi SUCCESS hari ini
                  </p>
                </div>
                <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
                  <TrendingUp className="size-4" />
                </span>
              </CardContent>
            </Card>

            <Card className="py-4 shadow-sm border-l-4 border-l-primary bg-primary/5">
              <CardContent className="flex items-start justify-between gap-2 px-5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Pendapatan ({days} Hari Terakhir)
                  </p>
                  <p className="mt-1 font-mono text-xl sm:text-2xl font-bold text-primary">
                    {formatCurrency(data.revenue.range)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Akumulasi rentang periode
                  </p>
                </div>
                <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <CircleDollarSign className="size-4" />
                </span>
              </CardContent>
            </Card>

            <Card className="py-4 shadow-sm border-l-4 border-l-sky-600 bg-sky-500/5">
              <CardContent className="flex items-start justify-between gap-2 px-5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    Total Seluruh Pendapatan
                  </p>
                  <p className="mt-1 font-mono text-xl sm:text-2xl font-bold text-sky-700 dark:text-sky-400">
                    {formatCurrency(data.revenue.total)}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Sejak hotel beroperasi
                  </p>
                </div>
                <span className="flex size-9 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600">
                  <CreditCard className="size-4" />
                </span>
              </CardContent>
            </Card>
          </div>
        </section>
      )}

      {/* 4. Grafik Tren Visual */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Grafik Tren Reservasi */}
        <DashboardTrendChart
          title="Tren Reservasi Harian"
          description={`Volume reservasi check-in baru selama ${days} hari terakhir`}
          data={data?.reservationTrend ?? []}
          unit="pesanan"
          tone="emerald"
        />

        {/* Grafik Tren Pendapatan (ADMIN) atau Distribusi Status Kamar (RECEPTIONIST) */}
        {isAdmin && data?.revenueTrend ? (
          <DashboardTrendChart
            title="Tren Pendapatan Harian"
            description={`Penerimaan pembayaran sukses selama ${days} hari terakhir`}
            data={data.revenueTrend}
            valueFormatter={(val) => formatCurrency(val)}
            tone="blue"
          />
        ) : (
          <Card className="p-5 shadow-sm">
            <CardHeader className="p-0 pb-3">
              <CardTitle className="text-base font-semibold">Distribusi Fisik Kamar</CardTitle>
              <CardDescription className="text-xs">
                Proporsi kesiapan kamar saat ini
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 pt-2 space-y-4">
              {ROOM_STATUS_VALUES.map((status) => {
                const opt = roomStatusOptions[status];
                const count = data?.roomStatus[status] ?? 0;
                const total = data?.roomStatus.total ?? 1;
                const pct = Math.round((count / (total || 1)) * 100);

                return (
                  <div key={status} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-medium">
                        <span className={`size-2 rounded-full ${opt.dotClassName}`} />
                        {opt.label}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {count} kamar ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${opt.dotClassName}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}
      </section>

      {/* 5. Tabel Reservasi Terbaru & Feed Aktivitas */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Reservasi Terbaru (Col Span 2 jika Admin, atau 3 jika Resepsionis) */}
        <div className={isAdmin ? "lg:col-span-2 space-y-4" : "lg:col-span-3 space-y-4"}>
          <div className="flex flex-col rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-semibold text-foreground">Reservasi Terbaru</h3>
                <p className="text-xs text-muted-foreground">
                  Daftar transaksi reservasi yang baru saja dibuat
                </p>
              </div>
              <Button asChild variant="ghost" size="sm" className="h-8 gap-1 text-xs">
                <Link href="/dashboard/reservations">
                  Semua Reservasi
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>

            <div className="mt-3 overflow-hidden rounded-xl border">
              {loading || !data ? (
                <div className="space-y-2 p-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-10 w-full" />
                  ))}
                </div>
              ) : data.recentReservations.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Belum ada data reservasi.
                </div>
              ) : (
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead className="pl-4">Kode</TableHead>
                      <TableHead>Tamu</TableHead>
                      <TableHead>Kamar</TableHead>
                      <TableHead>Check-In/Out</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="pr-4 text-right">Tagihan</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.recentReservations.map((res) => (
                      <TableRow key={res.id}>
                        <TableCell className="pl-4 font-mono text-xs font-semibold text-primary">
                          <Link
                            href={`/dashboard/reservations/${res.id}`}
                            className="hover:underline"
                          >
                            {res.reservationCode}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs font-medium">
                          {res.guest.fullName}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          Kamar {res.room.roomNumber} ({res.room.roomType.name})
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {formatDateOnly(res.checkInDate)} – {formatDateOnly(res.checkOutDate)}
                        </TableCell>
                        <TableCell className="text-center">
                          <ReservationStatusBadge status={res.status} />
                        </TableCell>
                        <TableCell className="pr-4 text-right font-mono text-xs font-semibold">
                          {formatCurrency(res.totalAmount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        </div>

        {/* Feed Aktivitas Terbaru (Khusus ADMIN) */}
        {isAdmin && data?.recentActivities && (
          <div className="lg:col-span-1">
            <ActivityLogsFeed activities={data.recentActivities} />
          </div>
        )}
      </section>

      {/* Banner Khusus Resepsionis */}
      {!isAdmin && (
        <Card className="border-dashed bg-card/60">
          <CardContent className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Shield className="size-5" />
              </span>
              <div>
                <p className="text-sm font-medium">
                  Hak Akses Operasional Resepsionis Aktif
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Anda memiliki akses penuh untuk check-in, check-out, penerbitan invoice, dan pencatatan pembayaran tamu. Laporan finansial audit dan log sistem dapat dilihat oleh Administrator.
                </p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard/check-in">
                Mulai Check-In Tamu
                <ArrowRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
