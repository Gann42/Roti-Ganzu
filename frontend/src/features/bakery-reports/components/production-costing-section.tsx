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

import { EmptyState } from "@/components/shared/empty-state";
import { SectionCard } from "@/components/shared/section-card";
import { StatCard } from "@/components/shared/stat-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

  const {
    summary,
    productComparisons,
    batchHistory,
    ingredientPriceChanges,
    incompleteRecipes,
  } = data;

  return (
    <section className="space-y-5">
      <SectionCard
        title="Analisis Biaya Produksi & HPP Aktual"
        description={`Dihitung dari snapshot immutable ProductionIngredient · Periode ${data.period.startDate} s.d. ${data.period.endDate}`}
        icon={Flame}
        action={
          <Button variant="outline" size="sm" asChild>
            <Link href="/dashboard/productions">
              <Flame className="size-3.5" aria-hidden="true" />
              Kelola Produksi
            </Link>
          </Button>
        }
        contentClassName="space-y-5"
      >
        {incompleteRecipes.length > 0 ? (
          <Alert variant="warning">
            <AlertTriangle aria-hidden="true" />
            <AlertTitle>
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
                    <strong>{rec.productName}</strong> ({rec.recipeCode}): bahan
                    tanpa harga —{" "}
                    {rec.missingIngredients.length > 0
                      ? rec.missingIngredients.join(", ")
                      : "belum ada komposisi"}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Biaya Produksi"
            value={formatCurrency(summary.totalProductionCost)}
            hint={`Dari ${formatNumber(summary.totalProductions)} transaksi produksi`}
            icon={Wallet}
            tone="brand"
          />
          <StatCard
            label="Rata-Rata HPP Aktual / Unit"
            value={
              summary.weightedAvgUnitHpp !== null
                ? formatCurrency(summary.weightedAvgUnitHpp)
                : "—"
            }
            hint={`Tertimbang pada ${formatNumber(summary.totalUnitsProduced)} unit`}
            icon={Scale}
            tone="neutral"
          />
          <StatCard
            label="Volume Produksi"
            value={`${formatNumber(summary.totalBatches)} batch`}
            hint={`${formatNumber(summary.totalUnitsProduced)} unit · ${formatNumber(summary.productsProducedCount)} produk jadi`}
            icon={Layers}
            tone="neutral"
          />
          <StatCard
            label="Biaya Bahan Tertinggi"
            value={
              summary.highestCostProduct ? (
                <span className="line-clamp-1 text-sm font-semibold leading-5">
                  {summary.highestCostProduct.productName}
                </span>
              ) : (
                <span className="text-sm font-medium text-muted-foreground">
                  Belum ada produksi
                </span>
              )
            }
            hint={
              summary.highestCostProduct
                ? `${formatCurrency(summary.highestCostProduct.totalActualCost)} · HPP ${formatCurrency(summary.highestCostProduct.actualAvgUnitHpp)}`
                : "Belum ada data produksi pada periode ini"
            }
            icon={TrendingUp}
            tone="warning"
          />
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 text-[13px] font-semibold text-foreground">
              <ChefHat className="size-4 text-primary" aria-hidden="true" />
              Perbandingan HPP Estimasi Resep vs HPP Aktual
            </h4>
            <span className="text-[11px] text-muted-foreground">
              Selisih positif (+) = aktual lebih tinggi dari estimasi resep
            </span>
          </div>

          {productComparisons.length === 0 ? (
            <EmptyState
              compact
              icon={ChefHat}
              title="Belum ada transaksi produksi"
              description="Perbandingan HPP akan tampil setelah produksi tercatat pada periode ini."
            />
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto rounded-lg border border-border lg:block">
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
                            <Badge variant="warning">Belum lengkap</Badge>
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
                                  ? "font-semibold text-danger"
                                  : row.variancePerUnit < 0
                                    ? "font-semibold text-success"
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
                            className={
                              row.actualMarginPerUnit >= 0
                                ? "text-xs font-semibold text-success"
                                : "text-xs font-semibold text-danger"
                            }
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

              {/* Tablet & mobile cards */}
              <div className="grid gap-3 md:grid-cols-2 lg:hidden">
                {productComparisons.map((row) => (
                  <div
                    key={row.productId}
                    className="rounded-lg border border-border bg-card p-3.5 text-xs"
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
                      <Badge variant="muted" className="tabular-nums">
                        {row.costSharePercent}% biaya
                      </Badge>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg bg-muted/35 p-2.5 tabular-nums">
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
                            row.variancePerUnit === null
                              ? "font-semibold text-muted-foreground"
                              : row.variancePerUnit > 0
                                ? "font-semibold text-danger"
                                : "font-semibold text-success"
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
      </SectionCard>

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard
          title="Perubahan Harga Bahan Baku"
          description={`Pelacakan harga satuan dari snapshot produksi periode terpilih (${formatNumber(summary.ingredientsWithPriceChangesCount)} bahan berubah harga)`}
          icon={Wheat}
          contentClassName="space-y-2.5"
        >
          {ingredientPriceChanges.length === 0 ? (
            <EmptyState
              compact
              icon={Wheat}
              title="Belum ada pemakaian bahan"
              description="Perubahan harga bahan baku akan tampil setelah ada produksi pada periode ini."
            />
          ) : (
            ingredientPriceChanges.slice(0, 8).map((ing) => (
              <div
                key={ing.ingredientId}
                className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/20 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-foreground">
                      {ing.ingredientName}
                    </span>
                    {ing.hasPriceChanged ? (
                      <Badge
                        variant={ing.deltaAmount > 0 ? "danger" : "success"}
                      >
                        {ing.deltaAmount > 0 ? (
                          <ArrowUpRight aria-hidden="true" />
                        ) : (
                          <ArrowDownRight aria-hidden="true" />
                        )}
                        {ing.deltaPercent !== null
                          ? `${ing.deltaPercent > 0 ? "+" : ""}${ing.deltaPercent}%`
                          : "Berubah"}
                      </Badge>
                    ) : (
                      <Badge variant="muted">Stabil</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                    Terpakai {formatNumber(ing.totalQuantityUsed)} {ing.unit} (
                    {ing.usagesCount}× batch) · Total{" "}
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
            ))
          )}
        </SectionCard>

        <SectionCard
          title="Riwayat HPP per Batch Produksi"
          description="Snapshot biaya aktual per batch & pergerakan HPP antarbatch produk yang sama"
          icon={History}
          contentClassName="space-y-2.5"
        >
          {batchHistory.length === 0 ? (
            <EmptyState
              compact
              icon={History}
              title="Belum ada riwayat batch"
              description="Riwayat HPP batch produksi akan tampil setelah produksi tercatat."
            />
          ) : (
            batchHistory.slice(0, 8).map((batch) => (
              <div
                key={batch.productionId}
                className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/20 p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-semibold text-primary">
                      {batch.productionNumber}
                    </span>
                    <Badge variant="outline" className="border-primary/25 text-primary">
                      v{batch.recipeVersion}
                    </Badge>
                  </div>
                  <p className="mt-0.5 font-medium text-foreground">
                    {batch.productName} ·{" "}
                    <span className="font-normal text-muted-foreground tabular-nums">
                      {formatNumber(batch.producedQuantity)} {batch.productUnit}{" "}
                      ({formatNumber(batch.batchCount)} batch)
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
                            ? "ml-1 font-semibold text-danger"
                            : batch.deltaFromPreviousBatch < 0
                              ? "ml-1 font-semibold text-success"
                              : "ml-1"
                        }
                      >
                        ({formatSignedCurrency(batch.deltaFromPreviousBatch)})
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>
            ))
          )}
        </SectionCard>
      </div>
    </section>
  );
}
