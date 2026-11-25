"use client";

import {
  AlertTriangle,
  ChefHat,
  Clock,
  Croissant,
  Pencil,
  Wheat,
} from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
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
import type { RecipeRecord } from "@/types/recipe";

interface RecipeDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipe: RecipeRecord | null;
  onEdit: (recipe: RecipeRecord) => void;
}

export function RecipeDetailDialog({
  open,
  onOpenChange,
  recipe,
  onEdit,
}: RecipeDetailDialogProps) {
  if (!open || !recipe) return null;

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={`${recipe.name}`}
      description={`Detail komposisi bahan baku, estimasi HPP, dan kesiapan stok resep ${recipe.code}.`}
      size="lg"
    >
      <div className="space-y-5">
        {/* Ringkasan Header Resep */}
        <div className="flex flex-col gap-3 rounded-xl border bg-secondary/35 p-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="font-mono text-xs">
                {recipe.code}
              </Badge>
              <Badge
                variant="outline"
                className="border-primary/30 bg-primary/10 text-primary"
              >
                v{recipe.version}
              </Badge>
              {recipe.isActive ? (
                <Badge
                  variant="outline"
                  className="border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                >
                  Aktif
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  Nonaktif
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1 text-sm font-semibold text-foreground">
              <Croissant className="size-4 text-primary" aria-hidden="true" />
              <span>{recipe.product.name}</span>
              <span className="font-mono text-xs font-normal text-muted-foreground">
                ({recipe.product.sku})
              </span>
            </div>

            <p className="text-xs text-muted-foreground">
              Kategori: <strong>{recipe.product.category.name}</strong> · Hasil
              per batch:{" "}
              <strong>
                {formatNumber(recipe.yieldQuantity)} {recipe.product.unit}
              </strong>{" "}
              · Harga jual POS:{" "}
              <strong>{formatCurrency(recipe.product.sellingPrice)}</strong>
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onOpenChange(false);
                onEdit(recipe);
              }}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
              Edit Resep
            </Button>
          </div>
        </div>

        {/* Peringatan jika ada bahan baku yang belum memiliki harga beli / modal */}
        {recipe.costCoverage && recipe.costCoverage !== "COMPLETE" ? (
          <Alert className="border-amber-600/35 bg-amber-500/10 text-amber-950 dark:text-amber-200">
            <AlertTriangle
              className="text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
            <AlertDescription>
              {recipe.costCoverage === "UNAVAILABLE"
                ? "Seluruh bahan baku pada resep ini belum memiliki harga beli maupun harga modal (> Rp 0), sehingga estimasi HPP belum tersedia."
                : `${formatNumber(recipe.missingCostItemsCount ?? 0)} dari ${formatNumber(recipe.itemsCount)} bahan baku belum memiliki harga beli maupun harga modal (> Rp 0), sehingga estimasi HPP baru bersifat parsial.`}
            </AlertDescription>
          </Alert>
        ) : null}

        {/* KPI Estimasi HPP & Kesiapan Stok */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border bg-card p-3.5">
            <p className="text-[11px] text-muted-foreground">
              Estimasi Biaya / Batch
            </p>
            <p className="mt-1 text-base font-bold text-foreground tabular-nums">
              {formatCurrency(recipe.estimatedBatchCost)}
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Untuk {formatNumber(recipe.yieldQuantity)} {recipe.product.unit}
            </p>
          </div>

          <div className="rounded-xl border bg-card p-3.5">
            <p className="text-[11px] text-muted-foreground">
              Estimasi HPP / {recipe.product.unit}
            </p>
            <p className="mt-1 text-base font-bold text-primary tabular-nums">
              {formatCurrency(recipe.estimatedUnitHpp)}
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              Berbasis harga beli / modal
            </p>
          </div>

          <div className="rounded-xl border bg-card p-3.5">
            <p className="text-[11px] text-muted-foreground">
              Estimasi Margin Kotor
            </p>
            <p
              className={`mt-1 text-base font-bold tabular-nums ${
                recipe.estimatedMarginPerUnit >= 0
                  ? "text-emerald-700 dark:text-emerald-300"
                  : "text-destructive"
              }`}
            >
              {formatCurrency(recipe.estimatedMarginPerUnit)}
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
              {recipe.estimatedMarginPercent}% dari harga jual
            </p>
          </div>

          <div className="rounded-xl border bg-card p-3.5">
            <p className="text-[11px] text-muted-foreground">
              Kesiapan Stok Bahan
            </p>
            <p
              className={`mt-1 text-base font-bold tabular-nums ${
                recipe.maxProducibleBatches > 0
                  ? "text-foreground"
                  : "text-amber-700 dark:text-amber-300"
              }`}
            >
              {formatNumber(recipe.maxProducibleBatches)} batch
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
              ≈ {formatNumber(recipe.maxProducibleBatches * recipe.yieldQuantity)}{" "}
              {recipe.product.unit}
            </p>
          </div>
        </div>

        {/* Tabel Komposisi Bahan Baku */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-sm font-semibold">
              <Wheat className="size-4 text-amber-700" aria-hidden="true" />
              Komposisi Bahan Baku ({recipe.itemsCount} item)
            </h4>
            <span className="text-[11px] text-muted-foreground">
              Satuan dasar terkunci per bahan baku
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table className="text-xs">
              <TableHeader>
                <TableRow>
                  <TableHead className="px-3">Bahan Baku</TableHead>
                  <TableHead className="px-2 text-right whitespace-nowrap">
                    Takaran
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
                {recipe.items.map((item) => {
                  const enoughForOneBatch = item.currentStock >= item.quantity;
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="px-3">
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">
                            {item.ingredientName}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
                            <span className="font-mono">
                              {item.ingredientSku}
                            </span>
                            {!item.ingredientIsActive ? (
                              <Badge
                                variant="outline"
                                className="border-destructive/30 bg-destructive/10 text-[10px] text-destructive"
                              >
                                Nonaktif
                              </Badge>
                            ) : null}
                            {item.notes ? <span>· {item.notes}</span> : null}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-2 text-right font-semibold whitespace-nowrap tabular-nums">
                        {formatNumber(item.quantity)} {item.unit}
                      </TableCell>
                      <TableCell className="px-2 text-right whitespace-nowrap tabular-nums">
                        <span
                          className={
                            enoughForOneBatch
                              ? "text-emerald-700 dark:text-emerald-300"
                              : "font-semibold text-destructive"
                          }
                        >
                          {formatNumber(item.currentStock)} {item.unit}
                        </span>
                        <span className="block text-[10px] text-muted-foreground">
                          {formatNumber(item.maxBatchesFromStock)} batch
                        </span>
                      </TableCell>
                      <TableCell className="px-2 text-right whitespace-nowrap tabular-nums">
                        {item.costSource === "UNAVAILABLE" ? (
                          <span className="font-medium text-amber-800 dark:text-amber-300">
                            Belum tersedia
                          </span>
                        ) : (
                          <>
                            <div>{formatCurrency(item.estimatedUnitCost)}</div>
                            <span className="text-[10px] text-muted-foreground">
                              {item.costSource === "LATEST_PURCHASE"
                                ? "Beli terakhir"
                                : "Modal master"}
                            </span>
                          </>
                        )}
                      </TableCell>
                      <TableCell className="px-3 text-right font-semibold whitespace-nowrap tabular-nums">
                        {item.costSource === "UNAVAILABLE" ? (
                          <span className="font-normal text-muted-foreground">
                            —
                          </span>
                        ) : (
                          formatCurrency(item.estimatedLineCost)
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Catatan & Jejak Audit */}
        {recipe.notes ? (
          <div className="rounded-xl border bg-secondary/30 p-3.5 text-xs">
            <p className="font-semibold text-foreground">Catatan Resep</p>
            <p className="mt-1 whitespace-pre-line text-muted-foreground">
              {recipe.notes}
            </p>
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5 border-t pt-3 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-1.5 leading-5">
            <ChefHat
              className="mt-0.5 size-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>
              Dibuat oleh <strong>{recipe.creator.name}</strong> (
              {formatDateTime(recipe.createdAt)})
              {recipe.updater ? (
                <>
                  {" "}
                  · Diperbarui oleh <strong>{recipe.updater.name}</strong> (
                  {formatDateTime(recipe.updatedAt)})
                </>
              ) : null}
            </span>
          </p>
          <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
            <Clock className="size-3.5" aria-hidden="true" />
            Riwayat produksi: {formatNumber(recipe.productionsCount)}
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
