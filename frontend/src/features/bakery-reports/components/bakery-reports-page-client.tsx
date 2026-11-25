"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  Banknote,
  BarChart3,
  Building2,
  CalendarDays,
  CircleDollarSign,
  CreditCard,
  Download,
  Info,
  LoaderCircle,
  Percent,
  QrCode,
  Receipt,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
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
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import type {
  BakerySalesReportData,
  ProductionCostingReportData,
  ReportExportType,
  ReportPreset,
} from "@/types/bakery-reports";
import type { PaymentMethod } from "@/types/sale";

import {
  downloadBakeryReportCsv,
  fetchBakeryProductionCosting,
  fetchBakerySalesReport,
} from "../api/bakery-reports-api";
import { ProductionCostingSection } from "./production-costing-section";
import { SalesBarChart } from "./sales-bar-chart";

const presetOptions: Array<{ value: ReportPreset; label: string }> = [
  { value: "today", label: "Hari Ini" },
  { value: "yesterday", label: "Kemarin" },
  { value: "7d", label: "7 Hari Terakhir" },
  { value: "30d", label: "30 Hari Terakhir" },
  { value: "this_month", label: "Bulan Ini" },
  { value: "custom", label: "Rentang Khusus" },
];

const methodVisuals: Record<
  PaymentMethod,
  { label: string; icon: typeof Banknote; barClass: string }
> = {
  CASH: { label: "Cash", icon: Banknote, barClass: "bg-emerald-600" },
  TRANSFER: {
    label: "Transfer Bank",
    icon: Building2,
    barClass: "bg-sky-600",
  },
  QRIS: { label: "QRIS", icon: QrCode, barClass: "bg-primary" },
  DEBIT: { label: "Kartu Debit", icon: CreditCard, barClass: "bg-amber-600" },
};

function todayJakartaInput(): string {
  const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
}

export function BakeryReportsPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";

  const [preset, setPreset] = useState<ReportPreset>("30d");
  const [customStart, setCustomStart] = useState(() => todayJakartaInput());
  const [customEnd, setCustomEnd] = useState(() => todayJakartaInput());
  const [appliedCustom, setAppliedCustom] = useState<{
    startDate: string;
    endDate: string;
  }>(() => {
    const today = todayJakartaInput();
    return { startDate: today, endDate: today };
  });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">("");

  const [report, setReport] = useState<BakerySalesReportData | null>(null);
  const [costingReport, setCostingReport] =
    useState<ProductionCostingReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<ReportExportType | null>(
    null,
  );
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const rangeParams = {
          preset,
          startDate:
            preset === "custom" ? appliedCustom.startDate : undefined,
          endDate: preset === "custom" ? appliedCustom.endDate : undefined,
        };

        const [result, costing] = await Promise.all([
          fetchBakerySalesReport({
            ...rangeParams,
            paymentMethod,
          }),
          isAdmin
            ? fetchBakeryProductionCosting(rangeParams).catch(() => null)
            : Promise.resolve(null),
        ]);

        if (!active) return;
        setReport(result);
        setCostingReport(costing);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            err,
            "Gagal memuat laporan penjualan GANZU BAKERY.",
          ),
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [isAdmin, preset, appliedCustom, paymentMethod, refreshKey]);

  function handleApplyCustomRange(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customStart || !customEnd) {
      toast({
        variant: "error",
        title: "Tanggal belum lengkap",
        description: "Pilih tanggal mulai dan tanggal akhir terlebih dahulu.",
      });
      return;
    }
    if (customStart > customEnd) {
      toast({
        variant: "error",
        title: "Rentang tanggal tidak valid",
        description:
          "Tanggal mulai tidak boleh lebih besar dari tanggal akhir.",
      });
      return;
    }
    setPreset("custom");
    setAppliedCustom({ startDate: customStart, endDate: customEnd });
  }

  async function handleExportCsv(type: ReportExportType) {
    setExportingType(type);
    try {
      const fileName = await downloadBakeryReportCsv(
        {
          preset,
          startDate:
            preset === "custom" ? appliedCustom.startDate : undefined,
          endDate: preset === "custom" ? appliedCustom.endDate : undefined,
          paymentMethod,
        },
        type,
      );
      toast({
        variant: "success",
        title: "CSV berhasil diunduh",
        description: `File ${fileName} siap dibuka di Microsoft Excel (UTF-8).`,
      });
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal mengekspor CSV",
        description: getApiErrorMessage(err, "Ekspor laporan CSV gagal."),
      });
    } finally {
      setExportingType(null);
    }
  }

  const gp = isAdmin ? report?.grossProfit ?? null : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            GANZU BAKERY · Analitik &amp; Pelaporan (WIB / Asia/Jakarta)
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">
              Laporan Penjualan
            </h2>
            <Badge variant="outline" className="text-[11px]">
              {isAdmin ? "Admin · Termasuk Laba Kotor" : "Kasir · Transaksi Saya"}
            </Badge>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            {isAdmin
              ? "Pantau omzet harian/mingguan/bulanan, perhitungan HPP & laba kotor berbasis snapshot modal, performa produk terlaris, serta ekspor CSV."
              : "Lihat ringkasan transaksi penjualan yang Anda proses beserta ekspor laporan CSV sesuai rentang tanggal."}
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exportingType !== null}
            onClick={() => handleExportCsv("summary")}
          >
            {exportingType === "summary" ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Download aria-hidden="true" />
            )}
            CSV Ringkasan
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={exportingType !== null}
            onClick={() => handleExportCsv("transactions")}
          >
            {exportingType === "transactions" ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Download aria-hidden="true" />
            )}
            CSV Transaksi
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={exportingType !== null}
            onClick={() => handleExportCsv("products")}
          >
            {exportingType === "products" ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Download aria-hidden="true" />
            )}
            CSV Produk Terjual
          </Button>
        </div>
      </header>

      {/* Filter Bar Periode & Metode Pembayaran */}
      <section className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {presetOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPreset(opt.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  preset === opt.value
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "border bg-secondary/50 text-foreground hover:bg-secondary"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Label
              htmlFor="report-method-filter"
              className="text-xs whitespace-nowrap text-muted-foreground"
            >
              Metode:
            </Label>
            <Select
              id="report-method-filter"
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as PaymentMethod | "")
              }
              className="h-8 w-40 text-xs"
            >
              <option value="">Semua metode</option>
              <option value="CASH">Cash</option>
              <option value="TRANSFER">Transfer Bank</option>
              <option value="QRIS">QRIS</option>
              <option value="DEBIT">Kartu Debit</option>
            </Select>
          </div>
        </div>

        {preset === "custom" ? (
          <form
            onSubmit={handleApplyCustomRange}
            className="flex flex-wrap items-end gap-3 border-t pt-3"
          >
            <div className="space-y-1">
              <Label
                htmlFor="report-start-date"
                className="text-xs text-muted-foreground"
              >
                Dari tanggal (WIB)
              </Label>
              <Input
                id="report-start-date"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <Label
                htmlFor="report-end-date"
                className="text-xs text-muted-foreground"
              >
                Sampai tanggal (WIB)
              </Label>
              <Input
                id="report-end-date"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-8 text-xs"
              />
            </div>
            <Button type="submit" size="sm" className="h-8">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              Terapkan Rentang
            </Button>
          </form>
        ) : null}

        {report ? (
          <p className="text-[11px] text-muted-foreground">
            Periode aktif:{" "}
            <strong className="text-foreground">
              {report.period.startDate}
            </strong>{" "}
            s.d.{" "}
            <strong className="text-foreground">{report.period.endDate}</strong>{" "}
            ({report.timezone}) · Hanya menghitung transaksi berstatus selesai.
          </p>
        ) : null}
      </section>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat laporan</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading && !report ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-24 rounded-xl" />
          </div>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : report ? (
        <>
          {/* Ringkasan Cepat: Harian / Mingguan / Bulanan */}
          <section className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border bg-card p-4 shadow-xs">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Penjualan Hari Ini
              </p>
              <p className="mt-1 text-xl font-bold text-primary tabular-nums">
                {formatCurrency(report.quickPeriods.today.totalRevenue)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {formatNumber(report.quickPeriods.today.transactions)} transaksi
                selesai
              </p>
            </div>
            <div className="rounded-xl border bg-card p-4 shadow-xs">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Penjualan Mingguan (7 Hari)
              </p>
              <p className="mt-1 text-xl font-bold text-foreground tabular-nums">
                {formatCurrency(report.quickPeriods.weekly.totalRevenue)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {formatNumber(report.quickPeriods.weekly.transactions)}{" "}
                transaksi selesai
              </p>
            </div>
            <div className="rounded-xl border bg-card p-4 shadow-xs">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Penjualan Bulanan (Bulan Ini)
              </p>
              <p className="mt-1 text-xl font-bold text-foreground tabular-nums">
                {formatCurrency(report.quickPeriods.monthly.totalRevenue)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {formatNumber(report.quickPeriods.monthly.transactions)}{" "}
                transaksi selesai
              </p>
            </div>
          </section>

          {/* 4 KPI Periode Terpilih */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <CircleDollarSign className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">Total Omzet</p>
                <p className="truncate text-lg font-bold leading-tight tabular-nums">
                  {formatCurrency(report.summary.totalRevenue)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
              <span className="flex size-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <Receipt className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] text-muted-foreground">
                  Jumlah Transaksi
                </p>
                <p className="text-lg font-bold leading-tight tabular-nums">
                  {formatNumber(report.summary.totalTransactions)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
              <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
                <TrendingUp className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] text-muted-foreground">
                  Rata-rata Transaksi
                </p>
                <p className="truncate text-lg font-bold leading-tight tabular-nums">
                  {formatCurrency(report.summary.averageOrderValue)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
              <span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-primary">
                <ShoppingBag className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] text-muted-foreground">
                  Item Terjual
                </p>
                <p className="text-lg font-bold leading-tight tabular-nums">
                  {formatNumber(report.summary.totalItemsSold)}
                </p>
              </div>
            </div>
          </section>

          {/* PANEL LABA KOTOR & HPP (KHUSUS ADMIN) */}
          {isAdmin && gp ? (
            <Card className="border-primary/25 shadow-xs">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Percent
                        className="size-4 text-primary"
                        aria-hidden="true"
                      />
                      Analisis Laba Kotor &amp; HPP (Khusus Admin)
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Dihitung dari penjualan bersih setelah diskon proporsional
                      dikurangi total HPP berdasarkan snapshot harga modal saat
                      transaksi.
                    </CardDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      gp.status === "ACCURATE"
                        ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-700"
                        : gp.status === "PARTIAL" || gp.status === "UNAVAILABLE"
                          ? "border-amber-600/35 bg-amber-500/15 text-amber-800"
                          : ""
                    }
                  >
                    {gp.status === "ACCURATE"
                      ? "Snapshot Modal Lengkap"
                      : gp.status === "PARTIAL"
                        ? "Sebagian Historis Tanpa Snapshot"
                        : gp.status === "UNAVAILABLE"
                          ? "Historis Belum Lengkap"
                          : "Belum Ada Transaksi"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {gp.warning ? (
                  <Alert>
                    <AlertTriangle aria-hidden="true" />
                    <AlertTitle>Catatan Data Historis Laba Kotor</AlertTitle>
                    <AlertDescription className="text-xs">
                      {gp.warning}
                    </AlertDescription>
                  </Alert>
                ) : null}

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border bg-background/70 p-3.5">
                    <p className="text-[11px] text-muted-foreground">
                      Total Penjualan Bersih
                    </p>
                    <p className="mt-1 text-lg font-bold tabular-nums">
                      {formatCurrency(gp.netSales)}
                    </p>
                    {report.summary.totalDiscount > 0 ? (
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        Setelah diskon {formatCurrency(report.summary.totalDiscount)}
                      </p>
                    ) : null}
                  </div>

                  <div className="rounded-xl border bg-background/70 p-3.5">
                    <p className="text-[11px] text-muted-foreground">
                      Total HPP (Snapshot Modal)
                    </p>
                    <p className="mt-1 text-lg font-bold tabular-nums">
                      {gp.totalCogs !== null
                        ? formatCurrency(gp.totalCogs)
                        : "Belum tersedia"}
                    </p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {formatNumber(gp.completeSnapshotItemsCount)} /{" "}
                      {formatNumber(gp.totalItemsCount)} item terverifikasi
                    </p>
                  </div>

                  <div className="rounded-xl border bg-emerald-500/5 p-3.5">
                    <p className="text-[11px] text-muted-foreground">
                      Laba Kotor
                    </p>
                    <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      {gp.grossProfit !== null
                        ? formatCurrency(gp.grossProfit)
                        : "Belum tersedia"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {gp.status === "PARTIAL"
                        ? `Dari penjualan bersih ${formatCurrency(gp.coveredNetSales)}`
                        : "Penjualan Bersih - HPP"}
                    </p>
                  </div>

                  <div className="rounded-xl border bg-primary/5 p-3.5">
                    <p className="text-[11px] text-muted-foreground">
                      Margin Laba Kotor
                    </p>
                    <p className="mt-1 text-lg font-bold text-primary tabular-nums">
                      {gp.grossMarginPercent !== null
                        ? `${gp.grossMarginPercent.toFixed(2)}%`
                        : "—"}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      (Laba Kotor / Penjualan Bersih)
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-lg border bg-secondary/35 px-3 py-2 text-[11px] text-muted-foreground">
                  <Info
                    className="mt-0.5 size-3.5 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span>{gp.methodology}</span>
                </div>
              </CardContent>
            </Card>
          ) : null}

          {/* Analisis Biaya Produksi & HPP Aktual (Khusus Admin — Stage 8.5) */}
          {isAdmin ? <ProductionCostingSection data={costingReport} /> : null}

          {/* Grafik Penjualan + Metode Pembayaran */}
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <Card className="shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3
                    className="size-4 text-primary"
                    aria-hidden="true"
                  />
                  Grafik Penjualan Harian
                </CardTitle>
                <CardDescription className="text-xs">
                  Tren omzet penjualan berdasarkan tanggal ({report.timezone})
                </CardDescription>
              </CardHeader>
              <CardContent>
                <SalesBarChart
                  data={report.dailySeries.map((d) => ({
                    date: d.date,
                    transactions: d.transactions,
                    revenue: d.totalRevenue,
                  }))}
                />
              </CardContent>
            </Card>

            <Card className="shadow-xs">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CreditCard
                    className="size-4 text-primary"
                    aria-hidden="true"
                  />
                  Ringkasan Metode Pembayaran
                </CardTitle>
                <CardDescription className="text-xs">
                  Proporsi Cash, Transfer Bank, QRIS, dan Debit
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3.5">
                {report.paymentMethods.map((item) => {
                  const visual = methodVisuals[item.method];
                  const Icon = visual.icon;
                  return (
                    <div key={item.method} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-medium">
                          <Icon
                            className="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                          />
                          {visual.label}
                          <Badge
                            variant="secondary"
                            className="px-1.5 py-0 text-[10px] tabular-nums"
                          >
                            {formatNumber(item.count)} trx
                          </Badge>
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(item.totalAmount)}{" "}
                          <span className="font-normal text-muted-foreground">
                            ({item.sharePercent}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className={`h-full rounded-full transition-all ${visual.barClass}`}
                          style={{ width: `${item.sharePercent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </section>

          {/* Tabel Produk Paling Laris */}
          <Card className="shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Award className="size-4 text-primary" aria-hidden="true" />
                Produk Paling Laris
              </CardTitle>
              <CardDescription className="text-xs">
                Rincian performa penjualan per produk pada periode terpilih
              </CardDescription>
            </CardHeader>
            <CardContent>
              {report.topProducts.length === 0 ? (
                <div className="rounded-xl border border-dashed py-10 text-center text-xs text-muted-foreground">
                  Belum ada produk terjual pada periode ini.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-4">Produk</TableHead>
                        <TableHead>Kategori</TableHead>
                        <TableHead className="text-right">Terjual</TableHead>
                        <TableHead className="text-right">
                          Penjualan Bersih
                        </TableHead>
                        {isAdmin ? (
                          <>
                            <TableHead className="text-right">HPP</TableHead>
                            <TableHead className="text-right">
                              Laba Kotor
                            </TableHead>
                            <TableHead className="pr-4 text-right">
                              Margin
                            </TableHead>
                          </>
                        ) : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.topProducts.map((item) => (
                        <TableRow key={item.productId}>
                          <TableCell className="pl-4">
                            <div className="flex flex-col">
                              <span className="font-medium text-foreground">
                                {item.productName}
                              </span>
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {item.productSku}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="text-xs">
                              {item.categoryName}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-medium tabular-nums">
                            {formatNumber(item.quantitySold)} {item.unit}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(item.netSales)}
                          </TableCell>
                          {isAdmin ? (
                            <>
                              <TableCell className="text-right text-xs text-muted-foreground tabular-nums">
                                {item.totalCogs !== null
                                  ? formatCurrency(item.totalCogs)
                                  : "—"}
                              </TableCell>
                              <TableCell className="text-right font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                                {item.grossProfit !== null
                                  ? formatCurrency(item.grossProfit)
                                  : "—"}
                              </TableCell>
                              <TableCell className="pr-4 text-right text-xs tabular-nums">
                                {item.marginPercent !== null
                                  ? `${item.marginPercent.toFixed(1)}%`
                                  : "—"}
                              </TableCell>
                            </>
                          ) : null}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Daftar Transaksi Periode Terpilih */}
          <Card className="shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Transaksi Periode Terpilih ({formatNumber(report.transactions.length)})
              </CardTitle>
              <CardDescription className="text-xs">
                Daftar transaksi selesai yang masuk dalam perhitungan laporan
              </CardDescription>
            </CardHeader>
            <CardContent>
              {report.transactions.length === 0 ? (
                <div className="rounded-xl border border-dashed py-10 text-center text-xs text-muted-foreground">
                  Tidak ada transaksi pada periode ini.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-4">No. Transaksi</TableHead>
                        <TableHead>Waktu</TableHead>
                        <TableHead>Kasir</TableHead>
                        <TableHead>Metode</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        {isAdmin ? (
                          <TableHead className="pr-4 text-right">
                            Laba Kotor
                          </TableHead>
                        ) : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {report.transactions.slice(0, 25).map((tx) => (
                        <TableRow key={tx.id}>
                          <TableCell className="pl-4 font-mono text-xs font-semibold">
                            {tx.invoiceNumber}
                          </TableCell>
                          <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                            {formatDateTime(tx.soldAt)}
                          </TableCell>
                          <TableCell className="text-xs">
                            {tx.cashierName}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-[11px]">
                              {methodVisuals[tx.paymentMethod].label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(tx.totalAmount)}
                          </TableCell>
                          {isAdmin ? (
                            <TableCell className="pr-4 text-right text-xs font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                              {tx.grossProfit !== null
                                ? formatCurrency(tx.grossProfit)
                                : "Historis"}
                            </TableCell>
                          ) : null}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
