"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ChefHat,
  Flame,
  History,
  Layers,
  Scale,
  TrendingUp,
  Wallet,
  Wheat,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import type { ProductionCostingReportData } from "@/types/bakery-reports";

interface ProductionCostingSectionProps {
  data: ProductionCostingReportData | null;
}

function formatSignedCurrency(value: number): string {
  if (value > 0) return `+${formatCurrency(value)}`;
  if (value < 0) return `-${formatCurrency(Math.abs(value))}`;
  return formatCurrency(0);
}

export function ProductionCostingSection({
  data,
}: ProductionCostingSectionProps) {
  if (!data) return null;

  const { summary, productComparisons, batchHistory, ingredientPriceChanges, incompleteRecipes } =
    data;

  return (
    <section className="space-y-4">
      <Card className="shadow-xs">
        <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Flame className="size-4 text-primary" aria-hidden="true" />
              Analisis Biaya Produksi &amp; HPP Aktual
            </CardTitle>
            <CardDescription className="text-xs">
              Dihitung dari snapshot immutable ProductionIngredient · Periode{" "}
              {data.period.startDate} s.d. {data.period.endDate}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/dashboard/productions">
                <Flame className="size-3.5" aria-hidden="true" />
                Kelola Produksi
              </Link>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Peringatan jika ada resep aktif yang harga bahannya belum tersedia */}
          {incompleteRecipes.length > 0 ? (
            <Alert className="border-amber-600/35 bg-amber-500/10 text-amber-950 dark:text-amber-200">
              <AlertTriangle
                className="text-amber-700 dark:text-amber-300"
                aria-hidden="true"
              />
              <AlertTitle className="text-xs font-semibold">
                {incompleteRecipes.length} Resep Aktif Belum Memiliki Harga Bahan
                Lengkap
              </AlertTitle>
              <AlertDescription className="mt-1 space-y-1 text-xs">
                <p>
                  Estimasi HPP untuk resep di bawah ini tidak dikarang dan
                  ditandai <strong>Belum lengkap</strong> hingga modal atau
                  penerimaan pembelian bahan baku tersedia:
                </p>
                <ul className="list-disc pl-4">
                  {incompleteRecipes.slice(0, 5).map((rec) => (
                    <li key={rec.recipeId}>
                      <strong>{rec.productName}</strong> ({rec.recipeCode}):
                      bahan tanpa harga —{" "}
                      {rec.missingIngredients.length > 0
                        ? rec.missingIngredients.join(", ")
                        : "belum ada komposisi"}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : null}

          {/* 4 KPI Biaya Produksi */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border bg-secondary/30 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Wallet className="size-3.5 text-primary" aria-hidden="true" />
                Total Biaya Produksi
              </p>
              <p className="mt-1 text-lg font-bold text-foreground tabular-nums">
                {formatCurrency(summary.totalProductionCost)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                Dari {formatNumber(summary.totalProductions)} transaksi produksi
              </p>
            </div>

            <div className="rounded-xl border bg-secondary/30 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Scale className="size-3.5 text-primary" aria-hidden="true" />
                Rata-Rata HPP Aktual / Unit
              </p>
              <p className="mt-1 text-lg font-bold text-primary tabular-nums">
                {summary.weightedAvgUnitHpp !== null
                  ? formatCurrency(summary.weightedAvgUnitHpp)
                  : "—"}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                Tertimbang pada {formatNumber(summary.totalUnitsProduced)} unit
              </p>
            </div>

            <div className="rounded-xl border bg-secondary/30 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Layers className="size-3.5 text-amber-700" aria-hidden="true" />
                Volume Produksi
              </p>
              <p className="mt-1 text-lg font-bold text-foreground tabular-nums">
                {formatNumber(summary.totalBatches)} batch
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                {formatNumber(summary.totalUnitsProduced)} unit ·{" "}
                {formatNumber(summary.productsProducedCount)} produk jadi
              </p>
            </div>

            <div className="rounded-xl border bg-primary/5 p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <TrendingUp
                  className="size-3.5 text-primary"
                  aria-hidden="true"
                />
                Biaya Bahan Tertinggi
              </p>
              {summary.highestCostProduct ? (
                <>
                  <p className="mt-1 truncate text-sm font-bold text-foreground">
                    {summary.highestCostProduct.productName}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-primary tabular-nums">
                    {formatCurrency(summary.highestCostProduct.totalActualCost)}{" "}
                    <span className="font-normal text-muted-foreground">
                      (HPP{" "}
                      {formatCurrency(
                        summary.highestCostProduct.actualAvgUnitHpp,
                      )}
                      )
                    </span>
                  </p>
                </>
              ) : (
                <p className="mt-1 text-sm font-medium text-muted-foreground">
                  Belum ada produksi
                </p>
              )}
            </div>
          </div>

          {/* Perbandingan HPP Estimasi Resep vs HPP Aktual Produksi */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-sm font-semibold">
                <ChefHat className="size-4 text-primary" aria-hidden="true" />
                Perbandingan HPP Estimasi Resep vs HPP Aktual (Diurutkan Biaya
                Tertinggi)
              </h4>
              <span className="text-[11px] text-muted-foreground">
                Selisih positif (+) = aktual lebih tinggi dari estimasi resep
              </span>
            </div>

            {productComparisons.length === 0 ? (
              <div className="rounded-xl border border-dashed py-8 text-center text-xs text-muted-foreground">
                Belum ada transaksi produksi tercatat pada periode ini.
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto rounded-xl border lg:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-4">Produk Jadi</TableHead>
                        <TableHead className="text-right">
                          Total Biaya Bahan
                        </TableHead>
                        <TableHead className="text-right">
                          HPP Estimasi Resep
                        </TableHead>
                        <TableHead className="text-right">
                          HPP Aktual / Unit
                        </TableHead>
                        <TableHead className="text-right">
                          Selisih (Variance)
                        </TableHead>
                        <TableHead className="pr-4 text-right">
                          Margin Aktual
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {productComparisons.map((row) => (
                        <TableRow key={row.productId}>
                          <TableCell className="pl-4">
                            <p className="font-medium text-foreground">
                              {row.productName}
                            </p>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              {row.productSku} ·{" "}
                              {formatNumber(row.totalBatches)} batch (
                              {formatNumber(row.totalUnitsProduced)} {row.unit})
                            </p>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            <p className="font-semibold text-foreground">
                              {formatCurrency(row.totalActualCost)}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {row.costSharePercent}% dari total biaya
                            </p>
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {row.estimatedRecipeUnitHpp !== null ? (
                              <>
                                <p className="font-medium text-foreground">
                                  {formatCurrency(row.estimatedRecipeUnitHpp)}
                                </p>
                                {row.recipeCode ? (
                                  <p className="text-[10px] text-muted-foreground">
                                    {row.recipeCode} · v{row.recipeVersion}
                                  </p>
                                ) : null}
                              </>
                            ) : (
                              <Badge
                                variant="outline"
                                className="border-amber-600/35 bg-amber-500/15 text-[10px] text-amber-900 dark:text-amber-300"
                              >
                                Belum lengkap
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            <p className="font-semibold text-primary">
                              {formatCurrency(row.actualAvgUnitHpp)}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              Terbaru: {formatCurrency(row.latestActualUnitHpp)}
                            </p>
                          </TableCell>
                          <TableCell className="text-right text-xs tabular-nums">
                            {row.variancePerUnit !== null ? (
                              <span
                                className={
                                  row.variancePerUnit > 0
                                    ? "font-semibold text-destructive"
                                    : row.variancePerUnit < 0
                                      ? "font-semibold text-emerald-700 dark:text-emerald-300"
                                      : "text-muted-foreground"
                                }
                              >
                                {formatSignedCurrency(row.variancePerUnit)}
                                {row.variancePercent !== null
                                  ? ` (${row.variancePercent > 0 ? "+" : ""}${row.variancePercent}%)`
                                  : ""}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="pr-4 text-right tabular-nums">
                            <p
                              className={`text-xs font-semibold ${
                                row.actualMarginPerUnit >= 0
                                  ? "text-emerald-700 dark:text-emerald-300"
                                  : "text-destructive"
                              }`}
                            >
                              {formatCurrency(row.actualMarginPerUnit)}
                            </p>
                            <p className="text-[10px] text-muted-foreground">
                              {row.actualMarginPercent !== null
                                ? `${row.actualMarginPercent}% vs POS`
                                : "—"}
                            </p>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {/* Tablet & Mobile Cards */}
                <div className="grid gap-3 md:grid-cols-2 lg:hidden">
                  {productComparisons.map((row) => (
                    <div
                      key={row.productId}
                      className="rounded-xl border bg-card p-3.5 text-xs shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground">
                            {row.productName}
                          </p>
                          <p className="font-mono text-[10px] text-muted-foreground">
                            {row.productSku} · {formatNumber(row.totalBatches)}{" "}
                            batch ({formatNumber(row.totalUnitsProduced)}{" "}
                            {row.unit})
                          </p>
                        </div>
                        <Badge variant="secondary" className="text-[10px] tabular-nums">
                          {row.costSharePercent}% biaya
                        </Badge>
                      </div>

                      <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg bg-secondary/35 p-2.5 tabular-nums">
                        <div>
                          <span className="text-[10px] text-muted-foreground">
                            Total Biaya Bahan
                          </span>
                          <p className="font-semibold">
                            {formatCurrency(row.totalActualCost)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground">
                            HPP Aktual / {row.unit}
                          </span>
                          <p className="font-semibold text-primary">
                            {formatCurrency(row.actualAvgUnitHpp)}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground">
                            Estimasi Resep
                          </span>
                          <p className="font-medium">
                            {row.estimatedRecipeUnitHpp !== null
                              ? formatCurrency(row.estimatedRecipeUnitHpp)
                              : "Belum lengkap"}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] text-muted-foreground">
                            Selisih / Margin
                          </span>
                          <p
                            className={
                              row.variancePerUnit !== null &&
                              row.variancePerUnit > 0
                                ? "font-semibold text-destructive"
                                : "font-semibold text-emerald-700 dark:text-emerald-300"
                            }
                          >
                            {row.variancePerUnit !== null
                              ? formatSignedCurrency(row.variancePerUnit)
                              : "—"}{" "}
                            · {row.actualMarginPercent ?? 0}%
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2-Kolom: Perubahan Harga Bahan Baku + Riwayat HPP per Batch */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Wheat className="size-4 text-amber-700" aria-hidden="true" />
              Perubahan Harga Bahan Baku
            </CardTitle>
            <CardDescription className="text-xs">
              Pelacakan harga satuan bahan baku dari snapshot produksi periode
              terpilih ({formatNumber(summary.ingredientsWithPriceChangesCount)}{" "}
              bahan mengalami perubahan harga)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {ingredientPriceChanges.length === 0 ? (
              <div className="rounded-xl border border-dashed py-8 text-center text-xs text-muted-foreground">
                Belum ada pemakaian bahan baku pada periode ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {ingredientPriceChanges.slice(0, 8).map((ing) => (
                  <div
                    key={ing.ingredientId}
                    className="flex flex-col gap-1.5 rounded-xl border bg-secondary/20 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">
                          {ing.ingredientName}
                        </span>
                        {ing.hasPriceChanged ? (
                          <Badge
                            variant="outline"
                            className={
                              ing.deltaAmount > 0
                                ? "gap-0.5 border-destructive/30 bg-destructive/10 text-[10px] text-destructive"
                                : "gap-0.5 border-emerald-600/30 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                            }
                          >
                            {ing.deltaAmount > 0 ? (
                              <ArrowUpRight className="size-3" aria-hidden="true" />
                            ) : (
                              <ArrowDownRight className="size-3" aria-hidden="true" />
                            )}
                            {ing.deltaPercent !== null
                              ? `${ing.deltaPercent > 0 ? "+" : ""}${ing.deltaPercent}%`
                              : "Berubah"}
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-[10px] text-muted-foreground"
                          >
                            Stabil
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        Terpakai {formatNumber(ing.totalQuantityUsed)} {ing.unit}{" "}
                        ({ing.usagesCount}× batch) · Total{" "}
                        {formatCurrency(ing.totalSpent)}
                      </p>
                    </div>

                    <div className="shrink-0 text-left tabular-nums sm:text-right">
                      <p className="font-semibold text-foreground">
                        {formatCurrency(ing.firstUnitCost)} →{" "}
                        {formatCurrency(ing.latestUnitCost)}/{ing.unit}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {ing.latestCostSource === "LATEST_PURCHASE"
                          ? "Sumber: Beli terakhir"
                          : "Sumber: Modal master"}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="size-4 text-primary" aria-hidden="true" />
              Riwayat HPP per Batch Produksi
            </CardTitle>
            <CardDescription className="text-xs">
              Snapshot biaya aktual per batch &amp; pergerakan HPP antarbatch
              produk yang sama
            </CardDescription>
          </CardHeader>
          <CardContent>
            {batchHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed py-8 text-center text-xs text-muted-foreground">
                Belum ada riwayat batch produksi pada periode ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {batchHistory.slice(0, 8).map((batch) => (
                  <div
                    key={batch.productionId}
                    className="flex flex-col gap-1.5 rounded-xl border bg-secondary/20 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-semibold text-primary">
                          {batch.productionNumber}
                        </span>
                        <Badge
                          variant="outline"
                          className="border-primary/25 bg-primary/10 text-[10px] text-primary"
                        >
                          v{batch.recipeVersion}
                        </Badge>
                      </div>
                      <p className="mt-0.5 font-medium text-foreground">
                        {batch.productName} ·{" "}
                        <span className="font-normal text-muted-foreground tabular-nums">
                          {formatNumber(batch.producedQuantity)}{" "}
                          {batch.productUnit} ({formatNumber(batch.batchCount)}{" "}
                          batch)
                        </span>
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {formatDateTime(batch.producedAt)}
                      </p>
                    </div>

                    <div className="shrink-0 text-left tabular-nums sm:text-right">
                      <p className="font-bold text-primary">
                        {formatCurrency(batch.actualUnitHpp)}/{batch.productUnit}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Batch: {formatCurrency(batch.actualTotalCost)}
                        {batch.deltaFromPreviousBatch !== null ? (
                          <span
                            className={
                              batch.deltaFromPreviousBatch > 0
                                ? " ml-1 font-semibold text-destructive"
                                : batch.deltaFromPreviousBatch < 0
                                  ? " ml-1 font-semibold text-emerald-700 dark:text-emerald-300"
                                  : " ml-1"
                            }
                          >
                            ({formatSignedCurrency(batch.deltaFromPreviousBatch)})
                          </span>
                        ) : null}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
