"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownToLine,
  BedDouble,
  Calendar,
  CreditCard,
  DollarSign,
  Download,
  Filter,
  LoaderCircle,
  Percent,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth";
import {
  downloadReportCsv,
  fetchDashboardReport,
} from "@/features/reports/api/reports-api";
import { ReportsTrendChart } from "@/features/reports/components/reports-trend-chart";
import { listRoomTypes } from "@/features/room-types/api/room-types-api";
import { formatCurrency, formatDateOnly, formatNumber } from "@/lib/format";
import type { DashboardReportData, RoomTypeReportStat } from "@/types/reports";
import type { RoomTypeWithCount } from "@/types/room";

function getTodayString(): string {
  const now = new Date();
  return now.toISOString().slice(0, 10);
}

function getPastDateString(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function getFirstDayOfMonthString(): string {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

export function ReportsDashboardClient() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  // Filter States
  const [startDate, setStartDate] = useState<string>(getPastDateString(29));
  const [endDate, setEndDate] = useState<string>(getTodayString());
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState<string>("");
  const [activePreset, setActivePreset] = useState<
    "7d" | "14d" | "30d" | "month" | "custom"
  >("30d");

  // Data States
  const [report, setReport] = useState<DashboardReportData | null>(null);
  const [roomTypes, setRoomTypes] = useState<RoomTypeWithCount[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState<number>(0);
  const [downloadingExport, setDownloadingExport] = useState<string | null>(
    null,
  );

  // Load available Room Types for filter
  useEffect(() => {
    let active = true;
    listRoomTypes()
      .then((res) => {
        if (active) setRoomTypes(res.roomTypes);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Load Report Data
  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        setError(null);
        setLoading(true);

        const data = await fetchDashboardReport({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          roomTypeId: selectedRoomTypeId || undefined,
        });

        if (active) {
          setReport(data);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Terjadi kesalahan saat memuat data laporan.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadData();

    return () => {
      active = false;
    };
  }, [startDate, endDate, selectedRoomTypeId, refreshKey]);

  // Handle Preset Clicks
  const handlePreset = (preset: "7d" | "14d" | "30d" | "month") => {
    setActivePreset(preset);
    const today = getTodayString();
    setEndDate(today);

    if (preset === "7d") {
      setStartDate(getPastDateString(6));
    } else if (preset === "14d") {
      setStartDate(getPastDateString(13));
    } else if (preset === "30d") {
      setStartDate(getPastDateString(29));
    } else if (preset === "month") {
      setStartDate(getFirstDayOfMonthString());
    }
  };

  // CSV Export Action
  const handleExport = async (
    type: "revenue" | "reservations" | "occupancy" | "payments" | "rooms",
  ) => {
    try {
      setDownloadingExport(type);
      const params = {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        roomTypeId: selectedRoomTypeId || undefined,
      };

      const dateSuffix = `${startDate || "awal"}_${endDate || "akhir"}`;

      if (type === "revenue") {
        await downloadReportCsv(
          "/reports/revenue/export",
          `laporan-pendapatan-${dateSuffix}.csv`,
          params,
        );
      } else if (type === "reservations") {
        await downloadReportCsv(
          "/reports/reservations/export",
          `laporan-reservasi-${dateSuffix}.csv`,
          params,
        );
      } else if (type === "occupancy") {
        await downloadReportCsv(
          "/reports/occupancy/export",
          `laporan-okupansi-${dateSuffix}.csv`,
          params,
        );
      } else if (type === "payments") {
        await downloadReportCsv(
          "/reports/payments/export",
          `laporan-pembayaran-${dateSuffix}.csv`,
          params,
        );
      } else if (type === "rooms") {
        await downloadReportCsv(
          "/reports/rooms/export",
          `laporan-kamar-${dateSuffix}.csv`,
          params,
        );
      }
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Gagal mengunduh file ekspor laporan.",
      );
    } finally {
      setDownloadingExport(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Halaman & Kontrol */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Laporan & Ekspor Data
            </h1>
            <Badge
              variant="outline"
              className={
                isAdmin
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "border-sky-500/30 bg-sky-500/10 text-sky-600"
              }
            >
              {isAdmin ? "Admin (Akses Penuh)" : "Resepsionis (Operasional)"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Laporan analitik reservasi, okupansi kamar, pendapatan finansial,
            dan ekspor CSV Pohon Inn.
          </p>
        </div>

        {/* Tombol Refresh */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRefreshKey((k) => k + 1)}
            disabled={loading}
            className="gap-2"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin text-primary" : ""}`}
            />
            Muat Ulang
          </Button>
        </div>
      </div>

      {/* Filter Bar Interaktif */}
      <div className="rounded-xl border border-border/80 bg-card p-4 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              Periode:
            </span>
            <Button
              variant={activePreset === "7d" ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs"
              onClick={() => handlePreset("7d")}
            >
              7 Hari Terakhir
            </Button>
            <Button
              variant={activePreset === "14d" ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs"
              onClick={() => handlePreset("14d")}
            >
              14 Hari Terakhir
            </Button>
            <Button
              variant={activePreset === "30d" ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs"
              onClick={() => handlePreset("30d")}
            >
              30 Hari Terakhir
            </Button>
            <Button
              variant={activePreset === "month" ? "default" : "outline"}
              size="sm"
              className="h-8 text-xs"
              onClick={() => handlePreset("month")}
            >
              Bulan Ini
            </Button>
          </div>

          {/* Date Range Inputs & Tipe Kamar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setActivePreset("custom");
                }}
                className="h-8 rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <span className="text-xs text-muted-foreground">-</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setActivePreset("custom");
                }}
                className="h-8 rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <select
                value={selectedRoomTypeId}
                onChange={(e) => setSelectedRoomTypeId(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Semua Tipe Kamar</option>
                {roomTypes.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section Tombol Ekspor CSV */}
        <div className="mt-4 border-t border-border/60 pt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <ArrowDownToLine className="h-4 w-4 text-primary" />
            <span>Ekspor Laporan (CSV Excel):</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs font-medium border-emerald-600/30 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                disabled={Boolean(downloadingExport)}
                onClick={() => handleExport("revenue")}
              >
                {downloadingExport === "revenue" ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                CSV Pendapatan
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs font-medium"
              disabled={Boolean(downloadingExport)}
              onClick={() => handleExport("reservations")}
            >
              {downloadingExport === "reservations" ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              CSV Reservasi
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs font-medium"
              disabled={Boolean(downloadingExport)}
              onClick={() => handleExport("occupancy")}
            >
              {downloadingExport === "occupancy" ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              CSV Okupansi
            </Button>

            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs font-medium"
                disabled={Boolean(downloadingExport)}
                onClick={() => handleExport("payments")}
              >
                {downloadingExport === "payments" ? (
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                CSV Pembayaran
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 text-xs font-medium"
              disabled={Boolean(downloadingExport)}
              onClick={() => handleExport("rooms")}
            >
              {downloadingExport === "rooms" ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              CSV Kamar
            </Button>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Gagal Memuat Laporan</AlertTitle>
          <AlertDescription className="flex items-center justify-between">
            <span>{error}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRefreshKey((k) => k + 1)}
              className="ml-4"
            >
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Loading State Skeleton */}
      {loading && !report && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Skeleton className="h-64 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
          <Skeleton className="h-72 rounded-xl" />
        </div>
      )}

      {/* Konten Utama Saat Data Tersedia */}
      {report && (
        <div className="space-y-6">
          {/* 1. Ringkasan Kartu KPI Metrik */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* KPI 1: Total Pendapatan (Admin Only) */}
            {isAdmin ? (
              <div className="rounded-xl border border-border/80 bg-card p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Total Pendapatan
                  </span>
                  <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
                    <DollarSign className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    {formatCurrency(report.totalRevenue ?? 0)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Dari {formatNumber(report.totalPayments ?? 0)} transaksi
                    sukses
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-border/80 bg-card p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Kapasitas Kamar
                  </span>
                  <div className="rounded-lg bg-primary/10 p-2 text-primary">
                    <BedDouble className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    {formatNumber(report.totalRooms)} Kamar
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatNumber(report.capacityRoomNights)} kamar-malam
                    tersedia
                  </p>
                </div>
              </div>
            )}

            {/* KPI 2: Total Reservasi */}
            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Total Reservasi
                </span>
                <div className="rounded-lg bg-sky-500/10 p-2 text-sky-600 dark:text-sky-400">
                  <Calendar className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-3">
                <p className="text-2xl font-bold tracking-tight text-foreground">
                  {formatNumber(report.totalReservations)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Melayani {formatNumber(report.totalGuests)} tamu menginap
                </p>
              </div>
            </div>

            {/* KPI 3: Tingkat Okupansi */}
            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-sm transition hover:shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Tingkat Okupansi
                </span>
                <div className="rounded-lg bg-amber-500/10 p-2 text-amber-600 dark:text-amber-400">
                  <Percent className="h-5 w-5" />
                </div>
              </div>
              <div className="mt-3">
                <div className="flex items-baseline justify-between">
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    {report.occupancyRate.toFixed(1)}%
                  </p>
                  <span className="text-xs font-medium text-muted-foreground">
                    {formatNumber(report.totalOccupiedRoomNights)} /{" "}
                    {formatNumber(report.capacityRoomNights)} malam
                  </span>
                </div>
                {/* Progress bar visual */}
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.max(0, report.occupancyRate))}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* KPI 4: Total Pembayaran / Tamu */}
            {isAdmin ? (
              <div className="rounded-xl border border-border/80 bg-card p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Total Pembayaran
                  </span>
                  <div className="rounded-lg bg-indigo-500/10 p-2 text-indigo-600 dark:text-indigo-400">
                    <CreditCard className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    {formatNumber(report.totalPayments ?? 0)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Rata-rata:{" "}
                    {report.totalPayments && report.totalPayments > 0
                      ? formatCurrency(
                          (report.totalRevenue ?? 0) / report.totalPayments,
                        )
                      : "Rp 0"}{" "}
                    / tx
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-border/80 bg-card p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Total Tamu
                  </span>
                  <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
                    <Users className="h-5 w-5" />
                  </div>
                </div>
                <div className="mt-3">
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    {formatNumber(report.totalGuests)} Tamu
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Dalam {formatNumber(report.totalReservations)} reservasi
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* 2. Grafik Tren */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Grafik 1: Tren Pendapatan (Admin Only) */}
            {isAdmin && report.dailyRevenue && (
              <ReportsTrendChart
                title="Tren Pendapatan Harian"
                description={`Total pendapatan sukses per hari (${report.period.totalDays} hari)`}
                data={report.dailyRevenue.map((d) => ({
                  date: d.date,
                  value: d.total,
                }))}
                valueFormatter={(val) => formatCurrency(val)}
                tone="blue"
              />
            )}

            {/* Grafik 2: Tren Reservasi Harian */}
            <div className={isAdmin && report.dailyRevenue ? "" : "lg:col-span-2"}>
              <ReportsTrendChart
                title="Tren Jumlah Reservasi"
                description={`Pemesanan check-in baru per hari (${report.period.totalDays} hari)`}
                data={report.dailyReservations.map((d) => ({
                  date: d.date,
                  value: d.count,
                }))}
                valueFormatter={(val) => `${formatNumber(val)}`}
                unit="reservasi"
                tone="emerald"
              />
            </div>
          </div>

          {/* 3. Statistik Tipe Kamar */}
          <div className="rounded-xl border border-border/80 bg-card p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-foreground tracking-tight">
                  Statistik & Performa Tipe Kamar
                </h3>
                <p className="text-xs text-muted-foreground">
                  Distribusi kamar, tingkat okupansi, dan reservasi per kategori
                  tipe kamar
                </p>
              </div>
              <Badge variant="outline" className="text-xs">
                {report.roomTypeStats.length} Kategori
              </Badge>
            </div>

            {report.roomTypeStats.length === 0 ? (
              <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-border/60 text-xs text-muted-foreground">
                Tidak ada data tipe kamar yang cocok
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border/80 bg-muted/30 text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Tipe Kamar</th>
                      <th className="px-4 py-3 font-semibold text-center">
                        Total Kamar
                      </th>
                      <th className="px-4 py-3 font-semibold text-center">
                        Total Reservasi
                      </th>
                      <th className="px-4 py-3 font-semibold text-center">
                        Tingkat Okupansi
                      </th>
                      {isAdmin && (
                        <th className="px-4 py-3 font-semibold text-right">
                          Total Pendapatan
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {report.roomTypeStats.map((stat: RoomTypeReportStat) => (
                      <tr
                        key={stat.roomTypeId}
                        className="transition-colors hover:bg-muted/40"
                      >
                        <td className="px-4 py-3.5 font-medium text-foreground">
                          {stat.roomTypeName}
                        </td>
                        <td className="px-4 py-3.5 text-center text-muted-foreground">
                          {stat.totalRooms}
                        </td>
                        <td className="px-4 py-3.5 text-center font-medium">
                          {stat.totalReservations}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <div className="inline-flex items-center gap-2">
                            <span className="font-semibold text-xs text-foreground">
                              {stat.occupancyRate.toFixed(1)}%
                            </span>
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                              <div
                                className="h-full rounded-full bg-amber-500"
                                style={{
                                  width: `${Math.min(100, Math.max(0, stat.occupancyRate))}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        {isAdmin && (
                          <td className="px-4 py-3.5 text-right font-bold text-foreground">
                            {formatCurrency(stat.revenue ?? 0)}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 4. Tabel Transaksi Terkini (Admin) / Info Operasional (Resepsionis) */}
          {isAdmin && report.recentTransactions && (
            <div className="rounded-xl border border-border/80 bg-card p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold text-foreground tracking-tight">
                    Ringkasan Transaksi Pembayaran Terakhir
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Transaksi pembayaran sukses yang tercatat pada rentang
                    tanggal yang dipilih
                  </p>
                </div>
                <Button variant="ghost" size="sm" asChild className="text-xs">
                  <Link href="/dashboard/payments">Semua Pembayaran →</Link>
                </Button>
              </div>

              {report.recentTransactions.length === 0 ? (
                <div className="flex h-24 items-center justify-center rounded-lg border border-dashed border-border/60 text-xs text-muted-foreground">
                  Tidak ada transaksi pembayaran pada periode ini
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border/80 bg-muted/30 text-xs uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Kode Bayar</th>
                        <th className="px-4 py-3 font-semibold">Kode Reservasi</th>
                        <th className="px-4 py-3 font-semibold">Nama Tamu</th>
                        <th className="px-4 py-3 font-semibold">Kamar</th>
                        <th className="px-4 py-3 font-semibold">Metode</th>
                        <th className="px-4 py-3 font-semibold">Tanggal</th>
                        <th className="px-4 py-3 font-semibold text-right">
                          Nominal
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {report.recentTransactions.map((tx) => (
                        <tr
                          key={tx.id}
                          className="transition-colors hover:bg-muted/40"
                        >
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-foreground">
                            {tx.paymentCode}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                            {tx.reservationCode}
                          </td>
                          <td className="px-4 py-3 font-medium text-foreground">
                            {tx.guestName}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            Kamar {tx.roomNumber} ({tx.roomTypeName})
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className="text-[11px]">
                              {tx.paymentMethod}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
                            {formatDateOnly(tx.paymentDate)}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-foreground">
                            {formatCurrency(tx.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Banner Resepsionis */}
          {!isAdmin && (
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-4 text-xs text-sky-800 dark:text-sky-300 flex items-start gap-3">
              <ShieldAlert className="h-5 w-5 text-sky-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-sm">Akses Laporan Operasional</p>
                <p className="mt-0.5 text-muted-foreground">
                  Akun Resepsionis memiliki wewenang untuk melihat dan mengekspor
                  data operasional (Reservasi, Okupansi Kamar, dan Kondisi
                  Kamar). Ringkasan finansial dan nominal pendapatan hanya dapat
                  diakses oleh Administrator.
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
