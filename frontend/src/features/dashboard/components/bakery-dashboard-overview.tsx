"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Banknote,
  BarChart3,
  Boxes,
  Building2,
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
  { label: string; icon: typeof Banknote; barClass: string }
> = {
  CASH: { label: "Tunai (Cash)", icon: Banknote, barClass: "bg-emerald-600" },
  TRANSFER: {
    label: "Transfer Bank",
    icon: Building2,
    barClass: "bg-sky-600",
  },
  QRIS: { label: "QRIS", icon: QrCode, barClass: "bg-primary" },
  DEBIT: { label: "Kartu Debit", icon: CreditCard, barClass: "bg-amber-600" },
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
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

  return (
    <div className="space-y-6">
      {/* Warm Chocolate-Brown Artisan Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary to-[#3a2212] px-6 py-7 text-primary-foreground shadow-sm sm:px-8 sm:py-8">
        <div
          className="pointer-events-none absolute -right-10 -top-16 size-56 rounded-full border border-white/10 bg-white/5"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-20 right-24 size-52 rounded-full border border-white/10 bg-white/5"
          aria-hidden="true"
        />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-primary-foreground/75">
                {todayFormatted || "GANZU BAKERY"}
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-medium tracking-wide">
                {isAdmin ? "Admin · Seluruh Toko" : "Kasir · Shift Aktif"}
              </span>
            </div>

            <h2 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              {greeting()}, {user?.name.split(" ")[0] ?? "Pengguna"}.
            </h2>

            <p className="max-w-xl text-xs leading-relaxed text-primary-foreground/80 sm:text-sm">
              GANZU BAKERY Point of Sale — Freshly Baked Everyday. Pantau
              penjualan harian, metode pembayaran, produk terlaris, dan
              ketersediaan stok secara real-time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              asChild
              variant="secondary"
              size="sm"
              className="gap-1.5 font-semibold text-primary shadow-sm"
            >
              <Link href="/dashboard/pos">
                <ShoppingBag className="size-4" aria-hidden="true" />
                Buka POS Kasir
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="gap-1.5 border-white/25 bg-white/10 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground"
            >
              <Link href="/dashboard/transactions">
                <Receipt className="size-4" aria-hidden="true" />
                Transaksi
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 border-white/25 bg-white/10 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground"
              onClick={refresh}
              disabled={loading}
            >
              {loading ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4" aria-hidden="true" />
              )}
              Segarkan
            </Button>
          </div>
        </div>
      </section>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat ringkasan</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {/* 4 KPI Utama */}
      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : data ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs font-medium">
                  Penjualan Hari Ini
                </CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <TrendingUp className="size-4" aria-hidden="true" />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tracking-tight tabular-nums">
                  {formatCurrency(data.today.salesTotal)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {formatNumber(data.today.transactionCount)} transaksi ·{" "}
                  {formatNumber(data.today.itemsSold)} item terjual
                </p>
              </CardContent>
            </Card>

            <Card className="shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs font-medium">
                  Total Pendapatan
                </CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <CircleDollarSign className="size-4" aria-hidden="true" />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tracking-tight tabular-nums">
                  {formatCurrency(data.overall.totalRevenue)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  Rata-rata {formatCurrency(data.overall.averageOrderValue)} /
                  struk
                </p>
              </CardContent>
            </Card>

            <Card className="shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs font-medium">
                  Jumlah Transaksi
                </CardDescription>
                <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
                  <Receipt className="size-4" aria-hidden="true" />
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tracking-tight tabular-nums">
                  {formatNumber(data.overall.totalTransactions)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {data.scope === "STORE"
                    ? "Total transaksi lunas toko"
                    : "Total transaksi lunas Anda"}
                </p>
              </CardContent>
            </Card>

            <Card className="shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardDescription className="text-xs font-medium">
                  Kondisi Stok Produk
                </CardDescription>
                <span
                  className={`flex size-8 items-center justify-center rounded-lg ${
                    data.inventorySnapshot.lowStockCount +
                      data.inventorySnapshot.outOfStockCount >
                    0
                      ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                      : "bg-secondary text-primary"
                  }`}
                >
                  {data.inventorySnapshot.lowStockCount +
                    data.inventorySnapshot.outOfStockCount >
                  0 ? (
                    <AlertTriangle className="size-4" aria-hidden="true" />
                  ) : (
                    <Boxes className="size-4" aria-hidden="true" />
                  )}
                </span>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tracking-tight tabular-nums">
                  {formatNumber(data.inventorySnapshot.totalProducts)} produk
                </p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {formatNumber(data.inventorySnapshot.lowStockCount)} menipis ·{" "}
                  {formatNumber(data.inventorySnapshot.outOfStockCount)} habis
                </p>
              </CardContent>
            </Card>
          </section>

          {/* Laba Kotor Ringkas (Khusus ADMIN — disembunyikan total untuk CASHIER) */}
          {isAdmin && data.grossProfit ? (
            <section className="rounded-xl border border-primary/25 bg-card p-4 shadow-xs">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Percent className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground">
                        Ringkasan Laba Kotor (Admin)
                      </h3>
                      {data.grossProfit.grossMarginPercent !== null ? (
                        <Badge
                          variant="outline"
                          className="border-emerald-600/30 bg-emerald-500/10 text-[11px] text-emerald-700"
                        >
                          Margin {data.grossProfit.grossMarginPercent.toFixed(1)}%
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {data.grossProfit.grossProfit !== null &&
                      data.grossProfit.totalCogs !== null ? (
                        <>
                          Laba Kotor:{" "}
                          <strong className="text-emerald-700 dark:text-emerald-300">
                            {formatCurrency(data.grossProfit.grossProfit)}
                          </strong>{" "}
                          · HPP:{" "}
                          <strong className="text-foreground">
                            {formatCurrency(data.grossProfit.totalCogs)}
                          </strong>
                        </>
                      ) : (
                        data.grossProfit.warning ??
                        "Belum ada transaksi dengan snapshot harga modal."
                      )}
                    </p>
                    {data.grossProfit.status === "PARTIAL" &&
                    data.grossProfit.warning ? (
                      <p className="mt-1 text-[11px] text-amber-800 dark:text-amber-300">
                        {data.grossProfit.warning}
                      </p>
                    ) : null}
                  </div>
                </div>
                <Button asChild variant="outline" size="sm" className="w-fit text-xs">
                  <Link href="/dashboard/reports">
                    Laporan Lengkap{" "}
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </section>
          ) : null}

          {/* Grafik Penjualan 7 Hari + Peringatan Stok Minimum */}
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <Card className="shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BarChart3
                      className="size-4 text-primary"
                      aria-hidden="true"
                    />
                    Grafik Penjualan 7 Hari Terakhir
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Tren pendapatan harian GANZU BAKERY (WIB)
                  </CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm" className="text-xs">
                  <Link href="/dashboard/reports">
                    Detail <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                <SalesBarChart data={data.dailyTrend} />
              </CardContent>
            </Card>

            <Card className="shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <AlertTriangle
                      className="size-4 text-amber-600"
                      aria-hidden="true"
                    />
                    Peringatan Stok Minimum
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Produk dengan stok di bawah atau sama dengan batas minimum
                  </CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm" className="text-xs">
                  <Link href="/dashboard/inventory">
                    Kelola <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {data.lowStockAlerts.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed bg-emerald-500/5 px-4 text-center">
                    <Boxes
                      className="size-7 text-emerald-600"
                      aria-hidden="true"
                    />
                    <p className="mt-2 text-xs font-semibold text-foreground">
                      Semua stok produk dalam kondisi aman
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Tidak ada produk yang menipis atau habis saat ini.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {data.lowStockAlerts.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-xl border bg-background/60 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {item.name}
                          </p>
                          <p className="font-mono text-[10px] text-muted-foreground">
                            {item.sku} · Min. {formatNumber(item.minStock)}{" "}
                            {item.unit}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className={
                            item.stock === 0
                              ? "shrink-0 border-destructive/35 bg-destructive/10 text-destructive tabular-nums"
                              : "shrink-0 border-amber-600/35 bg-amber-500/15 text-amber-800 dark:text-amber-300 tabular-nums"
                          }
                        >
                          {item.stock === 0
                            ? "Habis"
                            : `Sisa ${formatNumber(item.stock)} ${item.unit}`}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* Grid: Produk Terlaris & Ringkasan Metode Pembayaran */}
          <section className="grid gap-5 lg:grid-cols-2">
            {/* Produk Terlaris */}
            <Card className="shadow-xs">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Award className="size-4 text-primary" aria-hidden="true" />
                    Produk Terlaris
                  </CardTitle>
                  <CardDescription className="text-xs">
                    5 menu GANZU BAKERY dengan penjualan terbanyak
                  </CardDescription>
                </div>
                <Button asChild variant="ghost" size="sm" className="text-xs">
                  <Link href="/dashboard/products">
                    Katalog <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </Button>
              </CardHeader>
              <CardContent>
                {data.topProducts.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-10 text-center">
                    <Croissant
                      className="size-7 text-muted-foreground/50"
                      aria-hidden="true"
                    />
                    <p className="mt-2 text-xs font-medium text-muted-foreground">
                      Belum ada data penjualan produk
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground/80">
                      Produk terlaris akan tampil otomatis setelah transaksi POS
                      dilakukan.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {data.topProducts.map((prod, idx) => (
                      <div
                        key={prod.productId}
                        className="flex items-center justify-between gap-3 rounded-xl border bg-background/60 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">
                              {prod.productName}
                            </p>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              {prod.productSku}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <p className="text-sm font-semibold text-primary">
                            {formatNumber(prod.totalQuantity)} terjual
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatCurrency(prod.totalRevenue)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Ringkasan Metode Pembayaran */}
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
                  Distribusi transaksi Cash, Transfer Bank, QRIS, dan Debit
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3.5">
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
                    <div key={item.method} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-medium text-foreground">
                          <Icon
                            className="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                          />
                          {cfg.label}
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
                            ({share}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className={`h-full rounded-full transition-all ${cfg.barClass}`}
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </section>

          {/* Transaksi Terbaru */}
          <Card className="shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="text-base">Transaksi Terbaru</CardTitle>
                <CardDescription className="text-xs">
                  5 transaksi terakhir di GANZU BAKERY
                </CardDescription>
              </div>
              <Button asChild variant="outline" size="sm" className="text-xs">
                <Link href="/dashboard/transactions">
                  Lihat Semua <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {data.recentSales.length === 0 ? (
                <div className="rounded-xl border border-dashed py-8 text-center text-xs text-muted-foreground">
                  Belum ada transaksi penjualan. Mulai transaksi di{" "}
                  <Link
                    href="/dashboard/pos"
                    className="font-semibold text-primary underline"
                  >
                    POS Kasir
                  </Link>
                  .
                </div>
              ) : (
                <div className="divide-y">
                  {data.recentSales.map((sale) => (
                    <div
                      key={sale.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-foreground">
                            {sale.invoiceNumber}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {sale.paymentMethod}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatDateTime(sale.soldAt)} · Kasir:{" "}
                          {sale.cashier.name} ·{" "}
                          {formatNumber(sale.totalQuantity)} item
                        </p>
                      </div>
                      <p className="text-sm font-bold text-primary tabular-nums">
                        {formatCurrency(sale.totalAmount)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Ringkasan Pembelian & Supplier (Khusus ADMIN — terpisah sepenuhnya dari omzet penjualan) */}
          {isAdmin && data.purchaseSummary ? (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Ringkasan Pembelian &amp; Supplier (Admin)
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Data pengadaan bahan baku — terpisah dari omzet penjualan POS.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm" className="text-xs">
                    <Link href="/dashboard/suppliers">
                      Supplier{" "}
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button asChild size="sm" className="text-xs">
                    <Link href="/dashboard/purchases">
                      Kelola Pembelian{" "}
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Card className="shadow-xs">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardDescription className="text-xs font-medium">
                      Pembelian Bulan Ini
                    </CardDescription>
                    <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <ClipboardList className="size-4" aria-hidden="true" />
                    </span>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold tracking-tight tabular-nums">
                      {formatCurrency(data.purchaseSummary.monthlyTotalAmount)}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                      {formatNumber(data.purchaseSummary.monthlyPurchaseCount)}{" "}
                      transaksi bulan ini
                    </p>
                  </CardContent>
                </Card>

                <Card className="shadow-xs">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardDescription className="text-xs font-medium">
                      Jumlah Pembelian
                    </CardDescription>
                    <span className="flex size-8 items-center justify-center rounded-lg bg-secondary text-primary">
                      <ShoppingBag className="size-4" aria-hidden="true" />
                    </span>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold tracking-tight tabular-nums">
                      {formatNumber(data.purchaseSummary.totalPurchaseCount)} PO
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Total transaksi pembelian aktif
                    </p>
                  </CardContent>
                </Card>

                <Card className="shadow-xs">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardDescription className="text-xs font-medium">
                      Pembelian Belum Lunas
                    </CardDescription>
                    <span className="flex size-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300">
                      <Wallet className="size-4" aria-hidden="true" />
                    </span>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold tracking-tight tabular-nums">
                      {formatNumber(data.purchaseSummary.unpaidPurchaseCount)} PO
                    </p>
                    <p className="mt-1 text-xs text-amber-800 dark:text-amber-300 tabular-nums">
                      Sisa tagihan:{" "}
                      {formatCurrency(
                        data.purchaseSummary.totalRemainingPayable,
                      )}
                    </p>
                  </CardContent>
                </Card>

                <Card className="shadow-xs">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardDescription className="text-xs font-medium">
                      Supplier Aktif
                    </CardDescription>
                    <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      <Truck className="size-4" aria-hidden="true" />
                    </span>
                  </CardHeader>
                  <CardContent>
                    <p className="text-2xl font-bold tracking-tight tabular-nums">
                      {formatNumber(data.purchaseSummary.activeSupplierCount)}{" "}
                      supplier
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Siap untuk pemesanan bahan baku
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card className="shadow-xs">
                <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="text-base">
                      Riwayat Pembelian Terbaru
                    </CardTitle>
                    <CardDescription className="text-xs">
                      5 transaksi pembelian bahan baku terakhir
                    </CardDescription>
                  </div>
                  <Button asChild variant="outline" size="sm" className="text-xs">
                    <Link href="/dashboard/purchases">
                      Lihat Semua{" "}
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  {data.purchaseSummary.recentPurchases.length === 0 ? (
                    <div className="rounded-xl border border-dashed py-8 text-center text-xs text-muted-foreground">
                      Belum ada transaksi pembelian bahan baku. Buat pembelian di{" "}
                      <Link
                        href="/dashboard/purchases"
                        className="font-semibold text-primary underline"
                      >
                        Modul Pembelian
                      </Link>
                      .
                    </div>
                  ) : (
                    <div className="divide-y">
                      {data.purchaseSummary.recentPurchases.map((po) => (
                        <div
                          key={po.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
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
                              {formatDateTime(po.purchaseDate)} · Supplier:{" "}
                              {po.supplierName} · {formatNumber(po.itemCount)}{" "}
                              produk
                            </p>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="text-sm font-bold text-primary">
                              {formatCurrency(po.totalAmount)}
                            </p>
                            {po.remainingAmount > 0 &&
                            po.status !== "CANCELLED" ? (
                              <p className="text-[11px] text-amber-800 dark:text-amber-300">
                                Sisa: {formatCurrency(po.remainingAmount)}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
