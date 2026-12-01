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
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { FilterPanel } from "@/components/shared/filter-panel";
import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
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
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import { formatTaxRate } from "@/lib/ppn";
import { cn } from "@/lib/utils";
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
  CASH: { label: "Cash", icon: Banknote, barClass: "bg-success" },
  TRANSFER: {
    label: "Transfer Bank",
    icon: Building2,
    barClass: "bg-[#947761]",
  },
  QRIS: { label: "QRIS", icon: QrCode, barClass: "bg-primary" },
  DEBIT: { label: "Kartu Debit", icon: CreditCard, barClass: "bg-warning" },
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
  const [costingError, setCostingError] = useState<string | null>(null);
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

        let nextCostingError: string | null = null;
        const [result, costing] = await Promise.all([
          fetchBakerySalesReport({
            ...rangeParams,
            paymentMethod,
          }),
          isAdmin
            ? fetchBakeryProductionCosting(rangeParams).catch((err) => {
                nextCostingError = getApiErrorMessage(
                  err,
                  "Gagal memuat laporan biaya produksi.",
                );
                return null;
              })
            : Promise.resolve(null),
        ]);

        if (!active) return;
        setReport(result);
        setCostingReport(costing);
        setCostingError(nextCostingError);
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
    <div className="space-y-5">
      <PageHeader
        eyebrow="Analitik & Pelaporan · WIB (Asia/Jakarta)"
        title="Laporan Penjualan"
        badge={
          <Badge variant={isAdmin ? "default" : "muted"}>
            {isAdmin ? "Admin · Termasuk Laba Kotor" : "Kasir · Transaksi Saya"}
          </Badge>
        }
        description={
          isAdmin
            ? "Pantau omzet harian, mingguan, dan bulanan, perhitungan HPP serta laba kotor berbasis snapshot modal, performa produk terlaris, dan ekspor CSV."
            : "Lihat ringkasan transaksi penjualan yang Anda proses beserta ekspor laporan CSV sesuai rentang tanggal."
        }
        actions={
          <>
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
          </>
        }
      />

      <FilterPanel className="space-y-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-muted/40 p-1">
            {presetOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setPreset(opt.value)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  preset === opt.value
                    ? "bg-card text-foreground shadow-[0_1px_2px_rgba(41,34,30,0.08)]"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <Label
              htmlFor="report-method-filter"
              className="whitespace-nowrap text-xs text-muted-foreground"
            >
              Metode
            </Label>
            <Select
              id="report-method-filter"
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as PaymentMethod | "")
              }
              className="w-44"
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
            className="flex flex-wrap items-end gap-3 border-t border-border pt-3"
          >
            <div className="space-y-1.5">
              <Label
                htmlFor="report-start-date"
                className="text-[11px] text-muted-foreground"
              >
                Dari tanggal (WIB)
              </Label>
              <Input
                id="report-start-date"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-9 w-40"
              />
            </div>
            <div className="space-y-1.5">
              <Label
                htmlFor="report-end-date"
                className="text-[11px] text-muted-foreground"
              >
                Sampai tanggal (WIB)
              </Label>
              <Input
                id="report-end-date"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-9 w-40"
              />
            </div>
            <Button type="submit" size="sm" className="h-9">
              <CalendarDays aria-hidden="true" />
              Terapkan Rentang
            </Button>
          </form>
        ) : null}

        {report ? (
          <p className="text-[11px] text-muted-foreground">
            Periode aktif:{" "}
            <strong className="font-medium text-foreground">
              {report.period.startDate}
            </strong>{" "}
            s.d.{" "}
            <strong className="font-medium text-foreground">
              {report.period.endDate}
            </strong>{" "}
            ({report.timezone}) · Hanya menghitung transaksi berstatus selesai.
          </p>
        ) : null}
      </FilterPanel>

      {error ? (
        <ErrorState
          title="Gagal memuat laporan"
          description={error}
          onRetry={refresh}
        />
      ) : null}

      {loading && !report ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Skeleton className="h-[74px] rounded-xl" />
            <Skeleton className="h-[74px] rounded-xl" />
            <Skeleton className="h-[74px] rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
          </div>
          <Skeleton className="h-64 rounded-xl" />
        </div>
      ) : report ? (
        <>
          {/* Ringkasan cepat periode standar */}
          <section className="grid gap-px overflow-hidden rounded-xl border border-border bg-border shadow-[var(--shadow-card)] sm:grid-cols-3">
            <div className="bg-card px-4 py-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Penjualan Hari Ini
              </p>
              <p className="mt-1 text-lg font-semibold tracking-[-0.01em] text-foreground tabular-nums">
                {formatCurrency(report.quickPeriods.today.totalRevenue)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                {formatNumber(report.quickPeriods.today.transactions)} transaksi
                selesai
              </p>
            </div>
            <div className="bg-card px-4 py-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Penjualan Mingguan (7 Hari)
              </p>
              <p className="mt-1 text-lg font-semibold tracking-[-0.01em] text-foreground tabular-nums">
                {formatCurrency(report.quickPeriods.weekly.totalRevenue)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                {formatNumber(report.quickPeriods.weekly.transactions)}{" "}
                transaksi selesai
              </p>
            </div>
            <div className="bg-card px-4 py-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">
                Penjualan Bulanan (Bulan Ini)
              </p>
              <p className="mt-1 text-lg font-semibold tracking-[-0.01em] text-foreground tabular-nums">
                {formatCurrency(report.quickPeriods.monthly.totalRevenue)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                {formatNumber(report.quickPeriods.monthly.transactions)}{" "}
                transaksi selesai
              </p>
            </div>
          </section>

          {/* KPI periode terpilih */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatCard
              label="Total Omzet"
              value={formatCurrency(report.summary.totalRevenue)}
              hint="Total penerimaan periode terpilih"
              icon={CircleDollarSign}
              tone="brand"
            />
            <StatCard
              label="Total Diskon"
              value={formatCurrency(report.summary.totalDiscount)}
              hint={`Item ${formatCurrency(report.summary.totalItemDiscount ?? 0)} · Global ${formatCurrency(report.summary.totalGlobalDiscount ?? 0)}`}
              icon={Percent}
              tone="warning"
            />
            <StatCard
              label="Total PPN Terkumpul"
              value={formatCurrency(report.summary.totalTax)}
              hint="Akumulasi PPN snapshot transaksi"
              icon={Percent}
              tone="neutral"
            />
            <StatCard
              label="Jumlah Transaksi"
              value={formatNumber(report.summary.totalTransactions)}
              hint="Transaksi berstatus selesai"
              icon={Receipt}
              tone="success"
            />
            <StatCard
              label="Item Terjual"
              value={formatNumber(report.summary.totalItemsSold)}
              hint={`Rata-rata ${formatCurrency(report.summary.averageOrderValue)}`}
              icon={ShoppingBag}
              tone="neutral"
            />
          </section>

          {/* Analisis laba kotor (admin) */}
          {isAdmin && gp ? (
            <SectionCard
              title="Analisis Laba Kotor & HPP"
              description="Dihitung dari penjualan bersih setelah diskon proporsional dikurangi total HPP berdasarkan snapshot harga modal saat transaksi."
              icon={Percent}
              action={
                <Badge
                  variant={
                    gp.status === "ACCURATE"
                      ? "success"
                      : gp.status === "PARTIAL" || gp.status === "UNAVAILABLE"
                        ? "warning"
                        : "muted"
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
              }
              contentClassName="space-y-4"
            >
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
                <div className="rounded-lg border border-border bg-muted/25 p-3.5">
                  <p className="text-[11px] text-muted-foreground">
                    Total Penjualan Bersih
                  </p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {formatCurrency(gp.netSales)}
                  </p>
                  {report.summary.totalDiscount > 0 ? (
                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                      Setelah diskon{" "}
                      {formatCurrency(report.summary.totalDiscount)}
                    </p>
                  ) : null}
                </div>

                <div className="rounded-lg border border-border bg-muted/25 p-3.5">
                  <p className="text-[11px] text-muted-foreground">
                    Total HPP (Snapshot Modal)
                  </p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {gp.totalCogs !== null
                      ? formatCurrency(gp.totalCogs)
                      : "Belum tersedia"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {formatNumber(gp.completeSnapshotItemsCount)} /{" "}
                    {formatNumber(gp.totalItemsCount)} item terverifikasi
                  </p>
                </div>

                <div className="rounded-lg border border-success/20 bg-success/[0.05] p-3.5">
                  <p className="text-[11px] text-muted-foreground">
                    Laba Kotor
                  </p>
                  <p className="mt-1 text-lg font-semibold text-success tabular-nums">
                    {gp.grossProfit !== null
                      ? formatCurrency(gp.grossProfit)
                      : "Belum tersedia"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {gp.status === "PARTIAL"
                      ? `Dari penjualan bersih ${formatCurrency(gp.coveredNetSales)}`
                      : "Penjualan bersih − HPP"}
                  </p>
                </div>

                <div className="rounded-lg border border-primary/15 bg-primary/[0.04] p-3.5">
                  <p className="text-[11px] text-muted-foreground">
                    Margin Laba Kotor
                  </p>
                  <p className="mt-1 text-lg font-semibold text-primary tabular-nums">
                    {gp.grossMarginPercent !== null
                      ? `${gp.grossMarginPercent.toFixed(2)}%`
                      : "—"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Laba kotor / penjualan bersih
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-lg bg-muted/40 px-3 py-2.5 text-[11px] leading-5 text-muted-foreground">
                <Info
                  className="mt-0.5 size-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>{gp.methodology}</span>
              </div>
            </SectionCard>
          ) : null}

          {isAdmin && costingError ? (
            <Alert variant="destructive">
              <AlertTriangle aria-hidden="true" />
              <AlertTitle>Gagal Memuat Laporan Biaya Produksi</AlertTitle>
              <AlertDescription className="text-xs">
                {costingError}
              </AlertDescription>
            </Alert>
          ) : null}

          {isAdmin ? <ProductionCostingSection data={costingReport} /> : null}

          {/* Grafik & metode pembayaran */}
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <SectionCard
              title="Grafik Penjualan Harian"
              description={`Tren omzet penjualan berdasarkan tanggal (${report.timezone})`}
              icon={BarChart3}
              contentClassName="pt-2"
            >
              <SalesBarChart
                data={report.dailySeries.map((d) => ({
                  date: d.date,
                  transactions: d.transactions,
                  revenue: d.totalRevenue,
                }))}
              />
            </SectionCard>

            <SectionCard
              title="Ringkasan Metode Pembayaran"
              description="Proporsi cash, transfer bank, QRIS, dan kartu debit"
              icon={CreditCard}
              contentClassName="space-y-4"
            >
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
                        <Badge variant="muted" className="tabular-nums">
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
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all",
                          visual.barClass,
                        )}
                        style={{ width: `${item.sharePercent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </SectionCard>
          </section>

          {/* Produk terlaris */}
          <SectionCard
            title="Produk Paling Laris"
            description="Rincian performa penjualan per produk pada periode terpilih"
            icon={Award}
            contentClassName="p-0"
          >
            {report.topProducts.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  compact
                  icon={Award}
                  title="Belum ada produk terjual"
                  description="Produk yang terjual pada periode ini akan tampil di sini."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Produk</TableHead>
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
                          <TableHead className="pr-5 text-right">
                            Margin
                          </TableHead>
                        </>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.topProducts.map((item) => (
                      <TableRow key={item.productId}>
                        <TableCell className="pl-5">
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
                          <Badge variant="muted">{item.categoryName}</Badge>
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
                            <TableCell className="text-right font-semibold text-success tabular-nums">
                              {item.grossProfit !== null
                                ? formatCurrency(item.grossProfit)
                                : "—"}
                            </TableCell>
                            <TableCell className="pr-5 text-right text-xs tabular-nums">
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
          </SectionCard>

          {/* Transaksi periode terpilih */}
          <SectionCard
            title={`Transaksi Periode Terpilih (${formatNumber(report.transactions.length)})`}
            description="Daftar transaksi selesai yang masuk dalam perhitungan laporan"
            icon={Receipt}
            contentClassName="p-0"
          >
            {report.transactions.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  compact
                  icon={Receipt}
                  title="Tidak ada transaksi"
                  description="Belum ada transaksi selesai pada periode ini."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">No. Transaksi</TableHead>
                      <TableHead>Waktu</TableHead>
                      <TableHead>Kasir</TableHead>
                      <TableHead>Metode</TableHead>
                      <TableHead className="text-right">Diskon</TableHead>
                      <TableHead className="text-right">PPN</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      {isAdmin ? (
                        <TableHead className="pr-5 text-right">
                          Laba Kotor
                        </TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.transactions.slice(0, 25).map((tx) => {
                      const hasPpn = Boolean(tx.taxEnabled || tx.tax > 0);
                      return (
                        <TableRow key={tx.id}>
                          <TableCell className="pl-5 font-mono text-xs font-semibold">
                            {tx.invoiceNumber}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                            {formatDateTime(tx.soldAt)}
                          </TableCell>
                          <TableCell className="text-xs">
                            {tx.cashierName}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {methodVisuals[tx.paymentMethod].label}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {tx.discount > 0 ? (
                              <div className="flex flex-col items-end">
                                <span className="font-medium text-foreground">
                                  -{formatCurrency(tx.discount)}
                                </span>
                                <span className="text-[10.5px] text-muted-foreground">
                                  Item {formatCurrency(tx.itemDiscountTotal ?? 0)} · Global{" "}
                                  {formatCurrency(tx.globalDiscountAmount ?? 0)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {hasPpn ? (
                              <span>
                                {formatCurrency(tx.tax)}{" "}
                                <span className="text-muted-foreground">
                                  ({formatTaxRate(tx.taxRate)}%)
                                </span>
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(tx.totalAmount)}
                          </TableCell>
                          {isAdmin ? (
                            <TableCell className="pr-5 text-right text-xs font-medium text-success tabular-nums">
                              {tx.grossProfit !== null
                                ? formatCurrency(tx.grossProfit)
                                : "Historis"}
                            </TableCell>
                          ) : null}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </>
      ) : null}
    </div>
  );
}
