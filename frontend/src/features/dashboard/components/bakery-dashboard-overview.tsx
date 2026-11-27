"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Banknote,
  Boxes,
  Building2,
  CalendarDays,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  Croissant,
  LoaderCircle,
  Percent,
  QrCode,
  Receipt,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { SalesBarChart } from "@/features/bakery-reports";
import {
  PurchasePaymentStatusBadge,
  PurchaseStatusBadge,
} from "@/features/purchases";
import { getBakeryDashboardSummary } from "@/features/sales";
import { useHasMounted } from "@/hooks/use-has-mounted";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import type { BakeryDashboardSummary, PaymentMethod } from "@/types/sale";

const paymentLabels: Record<
  PaymentMethod,
  { label: string; icon: typeof Banknote }
> = {
  CASH: { label: "Tunai", icon: Banknote },
  TRANSFER: { label: "Transfer Bank", icon: Building2 },
  QRIS: { label: "QRIS", icon: QrCode },
  DEBIT: { label: "Kartu Debit", icon: CreditCard },
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

function saleStatusBadge(status: string) {
  if (status === "COMPLETED") {
    return <Badge variant="success">Selesai</Badge>;
  }
  return <Badge variant="muted">{status}</Badge>;
}

export function BakeryDashboardOverview() {
  const { user } = useAuth();
  const mounted = useHasMounted();
  const isAdmin = user?.role === "ADMIN";

  const [data, setData] = useState<BakeryDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    if (!mounted) return;
    let active = true;

    async function load() {
      try {
        const result = await getBakeryDashboardSummary(7);
        if (!active) return;
        setData(result);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            err,
            "Gagal memuat ringkasan dashboard GANZU BAKERY.",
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
  }, [mounted, refreshKey]);

  const todayFormatted = mounted
    ? new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date())
    : "";

  const totalPaymentRevenue =
    data?.paymentMethods.reduce((sum, item) => sum + item.totalAmount, 0) ?? 0;

  const stockAlertCount =
    (data?.inventorySnapshot.lowStockCount ?? 0) +
    (data?.inventorySnapshot.outOfStockCount ?? 0);

  return (
    <div className="space-y-5">
      {/* Page header minimalis — bebas hero banner & bebas duplikasi badge */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              {todayFormatted || "GANZU BAKERY"}
            </span>
            <span className="text-border" aria-hidden="true">
              ·
            </span>
            <span className="font-medium text-primary/90">
              {isAdmin ? "Cakupan Seluruh Toko" : "Shift Kasir"}
            </span>
          </div>

          <h1 className="mt-1.5 text-[22px] font-semibold tracking-[-0.02em] text-foreground sm:text-2xl">
            Ringkasan Toko
          </h1>
          <p className="mt-1 max-w-2xl text-[13px] leading-6 text-muted-foreground">
            {greeting()}, {user?.name.split(" ")[0] ?? "Pengguna"}. Pantau
            performa penjualan, margin, dan kondisi stok GANZU BAKERY hari ini.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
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
            Segarkan
          </Button>
          <Button asChild size="sm">
            <Link href="/dashboard/pos">
              <ShoppingBag aria-hidden="true" />
              Buka POS Kasir
            </Link>
          </Button>
        </div>
      </header>

      {error ? (
        <ErrorState
          title="Ringkasan gagal dimuat"
          description={error}
          onRetry={refresh}
        />
      ) : null}

      {loading && !data ? (
        <DashboardSkeleton />
      ) : data ? (
        <>
          {/* 4 KPI utama */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Penjualan Hari Ini"
              value={formatCurrency(data.today.salesTotal)}
              hint={`${formatNumber(data.today.transactionCount)} transaksi · ${formatNumber(data.today.itemsSold)} item terjual`}
              icon={TrendingUp}
              tone="brand"
            />
            <StatCard
              label="Total Pendapatan"
              value={formatCurrency(data.overall.totalRevenue)}
              hint={`Rata-rata ${formatCurrency(data.overall.averageOrderValue)} / struk`}
              icon={CircleDollarSign}
              tone="success"
            />
            <StatCard
              label="Jumlah Transaksi"
              value={formatNumber(data.overall.totalTransactions)}
              hint={
                data.scope === "STORE"
                  ? "Transaksi lunas seluruh toko"
                  : "Transaksi lunas yang Anda proses"
              }
              icon={Receipt}
              tone="neutral"
            />
            <StatCard
              label="Kondisi Stok Produk"
              value={`${formatNumber(data.inventorySnapshot.totalProducts)} produk`}
              hint={`${formatNumber(data.inventorySnapshot.lowStockCount)} menipis · ${formatNumber(data.inventorySnapshot.outOfStockCount)} habis`}
              icon={stockAlertCount > 0 ? AlertTriangle : Boxes}
              tone={stockAlertCount > 0 ? "warning" : "success"}
            />
          </section>

          {/* Ringkasan laba kotor — khusus admin */}
          {isAdmin && data.grossProfit ? (
            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)]">
              <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5 sm:py-4">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/[0.07] text-primary">
                    <Percent className="size-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-semibold leading-5 tracking-tight text-foreground">
                      Ringkasan Laba Kotor
                    </h3>
                    <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                      Dihitung dari snapshot harga modal pada transaksi selesai.
                    </p>
                  </div>
                </div>
                <Button asChild variant="ghost" size="sm" className="shrink-0">
                  <Link href="/dashboard/reports">
                    Laporan
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4">
                <div className="border-r border-b border-border px-4 py-3.5 sm:px-5 sm:py-4 lg:border-b-0">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Laba Kotor
                  </p>
                  <p className="mt-1.5 text-lg font-semibold tracking-tight text-success tabular-nums sm:text-xl">
                    {data.grossProfit.grossProfit !== null
                      ? formatCurrency(data.grossProfit.grossProfit)
                      : "—"}
                  </p>
                </div>
                <div className="border-b border-border px-4 py-3.5 sm:px-5 sm:py-4 lg:border-r lg:border-b-0">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    HPP
                  </p>
                  <p className="mt-1.5 text-lg font-semibold tracking-tight text-foreground tabular-nums sm:text-xl">
                    {data.grossProfit.totalCogs !== null
                      ? formatCurrency(data.grossProfit.totalCogs)
                      : "—"}
                  </p>
                </div>
                <div className="border-r border-border px-4 py-3.5 sm:px-5 sm:py-4">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Margin
                  </p>
                  <p className="mt-1.5 text-lg font-semibold tracking-tight text-foreground tabular-nums sm:text-xl">
                    {data.grossProfit.grossMarginPercent !== null
                      ? `${data.grossProfit.grossMarginPercent.toFixed(1)}%`
                      : "—"}
                  </p>
                </div>
                <div
                  className={
                    data.grossProfit.missingSnapshotSalesCount > 0 ||
                    data.grossProfit.status === "PARTIAL"
                      ? "bg-warning/[0.05] px-4 py-3.5 sm:px-5 sm:py-4"
                      : "bg-muted/30 px-4 py-3.5 sm:px-5 sm:py-4"
                  }
                >
                  <p className="text-[11px] font-medium text-muted-foreground">
                    Kelengkapan Data
                  </p>
                  {data.grossProfit.missingSnapshotSalesCount > 0 ||
                  data.grossProfit.status === "PARTIAL" ? (
                    <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-4 text-[#96651f]">
                      <AlertTriangle
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        {data.grossProfit.missingSnapshotSalesCount > 0
                          ? `${formatNumber(data.grossProfit.missingSnapshotSalesCount)} transaksi tanpa snapshot modal.`
                          : data.grossProfit.warning ??
                            "Sebagian transaksi tanpa snapshot modal."}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[11px] leading-4 text-success">
                      Seluruh transaksi memiliki snapshot modal.
                    </p>
                  )}
                </div>
              </div>
            </section>
          ) : null}

          {/* Grafik penjualan + peringatan stok */}
          <section className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <SectionCard
              title="Penjualan 7 Hari Terakhir"
              description="Tren pendapatan harian GANZU BAKERY (WIB)"
              icon={TrendingUp}
              action={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/dashboard/reports">
                    Detail
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              }
              contentClassName="p-4 sm:p-5"
            >
              <SalesBarChart data={data.dailyTrend} />
            </SectionCard>

            <SectionCard
              title="Peringatan Stok Minimum"
              description="Produk pada atau di bawah batas minimum"
              icon={AlertTriangle}
              action={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/dashboard/inventory">
                    Kelola
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              }
              contentClassName={
                data.lowStockAlerts.length === 0
                  ? "flex items-center justify-center p-4 sm:p-5"
                  : "p-4 sm:p-5"
              }
            >
              {data.lowStockAlerts.length === 0 ? (
                <EmptyState
                  icon={Boxes}
                  title="Semua stok aman"
                  description="Tidak ada produk yang menipis atau habis saat ini."
                  tone="success"
                  className="w-full py-10"
                />
              ) : (
                <div className="space-y-1">
                  {data.lowStockAlerts.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 border-b border-border/70 py-2.5 last:border-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-foreground">
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                          {item.sku} · Min. {formatNumber(item.minStock)}{" "}
                          {item.unit}
                        </p>
                      </div>
                      <Badge
                        variant={item.stock === 0 ? "danger" : "warning"}
                        className="shrink-0 tabular-nums"
                      >
                        {item.stock === 0
                          ? "Habis"
                          : `Sisa ${formatNumber(item.stock)} ${item.unit}`}
                      </Badge>
                    </div>
                  ))}
                  {data.lowStockAlerts.length > 5 ? (
                    <Link
                      href="/dashboard/inventory"
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                    >
                      +{data.lowStockAlerts.length - 5} produk lainnya
                      <ArrowRight className="size-3" aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>
              )}
            </SectionCard>
          </section>

          {/* Produk terlaris + metode pembayaran */}
          <section className="grid gap-4 xl:grid-cols-2">
            <SectionCard
              title="Produk Terlaris"
              description="5 produk dengan penjualan terbanyak"
              icon={Award}
              action={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/dashboard/products">
                    Katalog
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              }
              contentClassName={
                data.topProducts.length === 0
                  ? "flex items-center justify-center p-4 sm:p-5"
                  : "p-4 sm:p-5"
              }
            >
              {data.topProducts.length === 0 ? (
                <EmptyState
                  icon={Croissant}
                  title="Belum ada data penjualan"
                  description="Produk terlaris tampil otomatis setelah transaksi POS dilakukan."
                  className="w-full py-10"
                />
              ) : (
                <div className="space-y-1">
                  {data.topProducts.slice(0, 5).map((prod, idx) => (
                    <div
                      key={prod.productId}
                      className="flex items-center justify-between gap-3 border-b border-border/70 py-2.5 last:border-0"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={
                            idx === 0
                              ? "flex size-7 shrink-0 items-center justify-center rounded-md bg-primary text-[11px] font-semibold text-primary-foreground tabular-nums"
                              : "flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-[11px] font-semibold text-muted-foreground tabular-nums"
                          }
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-medium text-foreground">
                            {prod.productName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {prod.productSku}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-[13px] font-semibold text-foreground">
                          {formatNumber(prod.totalQuantity)} terjual
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatCurrency(prod.totalRevenue)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>

            <SectionCard
              title="Metode Pembayaran"
              description="Distribusi transaksi berdasarkan metode bayar"
              icon={CreditCard}
              contentClassName={
                totalPaymentRevenue === 0
                  ? "flex items-center justify-center p-4 sm:p-5"
                  : "p-4 sm:p-5"
              }
            >
              {totalPaymentRevenue === 0 ? (
                <EmptyState
                  icon={Wallet}
                  title="Belum ada pembayaran"
                  description="Distribusi metode pembayaran akan tampil setelah transaksi pertama."
                  className="w-full py-10"
                />
              ) : (
                <div className="space-y-4">
                  {data.paymentMethods.map((item) => {
                    const cfg = paymentLabels[item.method];
                    const Icon = cfg.icon;
                    const share =
                      totalPaymentRevenue > 0
                        ? Math.round(
                            (item.totalAmount / totalPaymentRevenue) * 100,
                          )
                        : 0;

                    return (
                      <div key={item.method}>
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex min-w-0 items-center gap-2 text-[13px] font-medium text-foreground">
                            <Icon
                              className="size-3.5 shrink-0 text-muted-foreground"
                              aria-hidden="true"
                            />
                            <span className="truncate">{cfg.label}</span>
                            <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
                              {formatNumber(item.count)} trx
                            </span>
                          </span>
                          <span className="shrink-0 text-[13px] font-semibold tabular-nums">
                            {formatCurrency(item.totalAmount)}
                            <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">
                              {share}%
                            </span>
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary/80 transition-all"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionCard>
          </section>

          {/* Transaksi terbaru */}
          <SectionCard
            title="Transaksi Terbaru"
            description="5 transaksi terakhir di GANZU BAKERY"
            icon={Receipt}
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/dashboard/transactions">
                  Lihat Semua
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            }
            contentClassName="p-0"
          >
            {data.recentSales.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Receipt}
                  title="Belum ada transaksi"
                  description="Mulai transaksi pertama di POS Kasir untuk melihat riwayat di sini."
                  action={
                    <Button asChild size="sm">
                      <Link href="/dashboard/pos">
                        <ShoppingBag aria-hidden="true" />
                        Buka POS Kasir
                      </Link>
                    </Button>
                  }
                  compact
                />
              </div>
            ) : (
              <>
                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>No. Transaksi</TableHead>
                        <TableHead>Waktu</TableHead>
                        <TableHead>Kasir</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead>Metode</TableHead>
                        <TableHead className="text-right">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.recentSales.slice(0, 5).map((sale) => (
                        <TableRow key={sale.id}>
                          <TableCell className="font-mono text-xs font-semibold text-foreground">
                            {sale.invoiceNumber}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDateTime(sale.soldAt)}
                          </TableCell>
                          <TableCell className="text-xs">
                            {sale.cashier.name}
                          </TableCell>
                          <TableCell className="text-right text-[13px] font-semibold tabular-nums">
                            {formatCurrency(sale.totalAmount)}
                          </TableCell>
                          <TableCell>
                            <span className="text-xs text-muted-foreground">
                              {paymentLabels[sale.paymentMethod]?.label ??
                                sale.paymentMethod}
                            </span>
                          </TableCell>
                          <TableCell className="text-right">
                            {saleStatusBadge(sale.status)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                <div className="divide-y divide-border md:hidden">
                  {data.recentSales.slice(0, 5).map((sale) => (
                    <div key={sale.id} className="px-4 py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-semibold text-foreground">
                            {sale.invoiceNumber}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatDateTime(sale.soldAt)} · {sale.cashier.name}
                          </p>
                        </div>
                        <p className="shrink-0 text-[13px] font-semibold tabular-nums">
                          {formatCurrency(sale.totalAmount)}
                        </p>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <Badge variant="muted">
                          {paymentLabels[sale.paymentMethod]?.label ??
                            sale.paymentMethod}
                        </Badge>
                        {saleStatusBadge(sale.status)}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </SectionCard>

          {/* Pembelian & supplier — khusus admin */}
          {isAdmin && data.purchaseSummary ? (
            <section className="space-y-4 pt-1">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
                    Pembelian &amp; Supplier
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Pengadaan bahan baku — terpisah dari omzet penjualan POS.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href="/dashboard/suppliers">
                      <Truck aria-hidden="true" />
                      Supplier
                    </Link>
                  </Button>
                  <Button asChild size="sm">
                    <Link href="/dashboard/purchases">
                      <ClipboardList aria-hidden="true" />
                      Kelola Pembelian
                    </Link>
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <MiniStat
                  label="Pembelian Bulan Ini"
                  value={formatCurrency(
                    data.purchaseSummary.monthlyTotalAmount,
                  )}
                  hint={`${formatNumber(data.purchaseSummary.monthlyPurchaseCount)} transaksi`}
                />
                <MiniStat
                  label="Total Pembelian"
                  value={`${formatNumber(data.purchaseSummary.totalPurchaseCount)} PO`}
                  hint="Tidak termasuk pembatalan"
                />
                <MiniStat
                  label="Belum Lunas"
                  value={`${formatNumber(data.purchaseSummary.unpaidPurchaseCount)} PO`}
                  hint={`Sisa ${formatCurrency(data.purchaseSummary.totalRemainingPayable)}`}
                  tone="warning"
                />
                <MiniStat
                  label="Supplier Aktif"
                  value={`${formatNumber(data.purchaseSummary.activeSupplierCount)} supplier`}
                  hint="Siap untuk pemesanan bahan baku"
                />
              </div>

              <SectionCard
                title="Riwayat Pembelian Terbaru"
                description="5 transaksi pembelian bahan baku terakhir"
                icon={ClipboardList}
                action={
                  <Button asChild variant="ghost" size="sm">
                    <Link href="/dashboard/purchases">
                      Lihat Semua
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                }
                contentClassName="p-4 sm:p-5"
              >
                {data.purchaseSummary.recentPurchases.length === 0 ? (
                  <EmptyState
                    icon={ClipboardList}
                    title="Belum ada pembelian"
                    description="Catat pembelian bahan baku pertama pada modul Pembelian."
                    compact
                  />
                ) : (
                  <div className="space-y-1">
                    {data.purchaseSummary.recentPurchases.map((po) => (
                      <div
                        key={po.id}
                        className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 py-2.5 last:border-0"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-foreground">
                              {po.purchaseNumber}
                            </span>
                            <PurchaseStatusBadge status={po.status} />
                            {po.status !== "CANCELLED" ? (
                              <PurchasePaymentStatusBadge
                                status={po.paymentStatus}
                              />
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatDateTime(po.purchaseDate)} ·{" "}
                            {po.supplierName} · {formatNumber(po.itemCount)}{" "}
                            produk
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="text-[13px] font-semibold text-foreground">
                            {formatCurrency(po.totalAmount)}
                          </p>
                          {po.remainingAmount > 0 &&
                          po.status !== "CANCELLED" ? (
                            <p className="mt-0.5 text-[11px] text-[#96651f]">
                              Sisa {formatCurrency(po.remainingAmount)}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function MiniStat({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "neutral" | "warning";
}) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3.5 shadow-[var(--shadow-card)]">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className="mt-1.5 truncate text-lg font-semibold tracking-tight text-foreground tabular-nums">
        {value}
      </p>
      <p
        className={
          tone === "warning"
            ? "mt-0.5 text-[11px] text-[#96651f] tabular-nums"
            : "mt-0.5 text-[11px] text-muted-foreground tabular-nums"
        }
      >
        {hint}
      </p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <Skeleton key={idx} className="h-[112px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-[118px] rounded-xl" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Skeleton className="h-[340px] rounded-xl" />
        <Skeleton className="h-[340px] rounded-xl" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-[300px] rounded-xl" />
        <Skeleton className="h-[300px] rounded-xl" />
      </div>
      <Skeleton className="h-[300px] rounded-xl" />
    </div>
  );
}
