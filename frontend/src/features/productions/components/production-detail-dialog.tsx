"use client";

import { ArrowRight, ChefHat, Clock, Croissant, Flame, Wheat } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import type { ProductionRecord } from "@/types/production";

interface ProductionDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  production: ProductionRecord | null;
}

export function ProductionDetailDialog({
  open,
  onOpenChange,
  production,
}: ProductionDetailDialogProps) {
  if (!open || !production) return null;

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={`Detail Produksi · ${production.productionNumber}`}
      description="Snapshot resep, pemakaian bahan baku, perubahan stok, dan HPP produksi yang bersifat permanen (immutable)."
      size="lg"
    >
      <div className="space-y-4">
        {/* Ringkasan Transaksi */}
        <div className="rounded-xl border bg-secondary/35 p-4 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-xs">
              {production.productionNumber}
            </Badge>
            <Badge
              variant="outline"
              className="border-primary/30 bg-primary/10 text-primary"
            >
              {production.recipeCode} · v{production.recipeVersion}
            </Badge>
            <Badge
              variant="outline"
              className="border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            >
              Tercatat
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
            <Croissant className="size-4 text-primary" aria-hidden="true" />
            <span>{production.productName}</span>
            <span className="font-mono text-xs font-normal text-muted-foreground">
              ({production.productSku})
            </span>
          </div>

          <p className="text-xs text-muted-foreground">
            Resep snapshot: <strong>{production.recipeNameSnapshot}</strong> ·
            Waktu produksi: <strong>{formatDateTime(production.producedAt)}</strong>
          </p>
        </div>

        {/* KPI Snapshot */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">Hasil Produksi</p>
            <p className="mt-1 text-base font-bold text-foreground tabular-nums">
              {formatNumber(production.producedQuantity)} {production.productUnit}
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
              {formatNumber(production.batchCount)} batch ×{" "}
              {formatNumber(production.yieldPerBatch)} {production.productUnit}
            </p>
          </div>

          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">
              Total Biaya Bahan
            </p>
            <p className="mt-1 text-base font-bold text-foreground tabular-nums">
              {formatCurrency(production.totalIngredientCost)}
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              {production.ingredientsCount} bahan baku
            </p>
          </div>

          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">
              HPP / {production.productUnit}
            </p>
            <p className="mt-1 text-base font-bold text-primary tabular-nums">
              {formatCurrency(production.unitProductionCost)}
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Snapshot biaya aktual
            </p>
          </div>

          <div className="rounded-xl border bg-card p-3">
            <p className="text-[11px] text-muted-foreground">Stok Produk Jadi</p>
            {production.addToFinishedStock &&
            production.finishedStockBefore !== null &&
            production.finishedStockAfter !== null ? (
              <>
                <p className="mt-1 flex items-center gap-1 text-sm font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {formatNumber(production.finishedStockBefore)}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                  {formatNumber(production.finishedStockAfter)}
                </p>
                <p className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
                  +{formatNumber(production.producedQuantity)}{" "}
                  {production.productUnit}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 text-xs font-semibold text-muted-foreground">
                  Tidak ditambah
                </p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  addToFinishedStock = false
                </p>
              </>
            )}
          </div>
        </div>

        {/* Tabel Pemakaian Bahan Baku */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-sm font-semibold">
              <Wheat className="size-4 text-amber-700" aria-hidden="true" />
              Pemakaian Bahan Baku ({production.ingredientsCount} item)
            </h4>
            <span className="text-[11px] text-muted-foreground">
              Snapshot biaya &amp; mutasi stok
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table className="text-xs">
              <TableHeader>
                <TableRow>
                  <TableHead className="px-3">Bahan Baku</TableHead>
                  <TableHead className="px-2 text-right whitespace-nowrap">
                    Terpakai
                  </TableHead>
                  <TableHead className="px-2 text-right whitespace-nowrap">
                    Stok
                  </TableHead>
                  <TableHead className="px-2 text-right whitespace-nowrap">
                    Harga
                  </TableHead>
                  <TableHead className="px-3 text-right whitespace-nowrap">
                    Subtotal
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {production.ingredients.map((ing) => (
                  <TableRow key={ing.id}>
                    <TableCell className="px-3">
                      <p className="font-medium text-foreground">
                        {ing.ingredientName}
                      </p>
                      <p className="font-mono text-[10px] text-muted-foreground">
                        {ing.ingredientSku} · {formatNumber(ing.quantityPerBatch)}{" "}
                        {ing.unit}/batch
                      </p>
                    </TableCell>
                    <TableCell className="px-2 text-right font-semibold whitespace-nowrap tabular-nums text-destructive">
                      -{formatNumber(ing.totalQuantityUsed)} {ing.unit}
                    </TableCell>
                    <TableCell className="px-2 text-right whitespace-nowrap tabular-nums">
                      <span>{formatNumber(ing.stockBefore)}</span>
                      <span className="mx-1 text-muted-foreground">→</span>
                      <span className="font-semibold text-foreground">
                        {formatNumber(ing.stockAfter)}
                      </span>
                      <span className="block text-[10px] text-muted-foreground">
                        {ing.unit}
                      </span>
                    </TableCell>
                    <TableCell className="px-2 text-right whitespace-nowrap tabular-nums">
                      <div>{formatCurrency(ing.unitCostSnapshot)}</div>
                      <span className="text-[10px] text-muted-foreground">
                        {ing.costSource === "LATEST_PURCHASE"
                          ? "Beli terakhir"
                          : "Modal master"}
                      </span>
                    </TableCell>
                    <TableCell className="px-3 text-right font-semibold whitespace-nowrap tabular-nums">
                      {formatCurrency(ing.totalCost)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        {production.notes ? (
          <div className="rounded-xl border bg-secondary/30 p-3 text-xs">
            <p className="font-semibold text-foreground">Catatan Produksi</p>
            <p className="mt-1 whitespace-pre-line text-muted-foreground">
              {production.notes}
            </p>
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5 border-t pt-3 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-1.5 leading-5">
            <Flame className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>
              Dicatat oleh <strong>{production.creator.name}</strong> (
              {formatDateTime(production.createdAt)})
            </span>
          </p>
          <span className="inline-flex shrink-0 items-center gap-1">
            <ChefHat className="size-3.5" aria-hidden="true" />
            <Clock className="size-3.5" aria-hidden="true" />
            Riwayat bersifat permanen
          </span>
        </div>

        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
