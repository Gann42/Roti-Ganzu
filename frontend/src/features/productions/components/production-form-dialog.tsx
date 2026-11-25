"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
  Flame,
  LoaderCircle,
  Wheat,
  XCircle,
} from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { ProductItem } from "@/types/product";
import type {
  CreateProductionPayload,
  ProductionPreview,
} from "@/types/production";
import type { RecipeRecord } from "@/types/recipe";

import { previewProduction } from "../api/productions-api";

interface ProductionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finishedGoods: ProductItem[];
  recipes: RecipeRecord[];
  submitting: boolean;
  error?: string | null;
  onSubmit: (payload: CreateProductionPayload) => Promise<void>;
}

function createIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `prd-${crypto.randomUUID()}`;
  }
  return `prd-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function ProductionFormDialog(props: ProductionFormDialogProps) {
  if (!props.open) return null;
  return <ProductionFormContent key="new-production" {...props} />;
}

function ProductionFormContent({
  onOpenChange,
  finishedGoods,
  recipes,
  submitting,
  error,
  onSubmit,
}: ProductionFormDialogProps) {
  const recipeByProductId = useMemo(
    () => new Map(recipes.map((r) => [r.productId, r])),
    [recipes],
  );

  // Prioritaskan produk jadi yang sudah memiliki resep aktif sebagai pilihan awal
  const defaultProductId = useMemo(() => {
    const withActiveRecipe = finishedGoods.find(
      (p) => recipeByProductId.get(p.id)?.isActive,
    );
    return withActiveRecipe?.id ?? finishedGoods[0]?.id ?? "";
  }, [finishedGoods, recipeByProductId]);

  const [productId, setProductId] = useState(defaultProductId);
  const [batchCountInput, setBatchCountInput] = useState("1");
  const [addToFinishedStock, setAddToFinishedStock] = useState(true);
  const [notes, setNotes] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    createIdempotencyKey(),
  );
  const submittingRef = useRef(false);

  const [previewState, setPreviewState] = useState<{
    key: string;
    data: ProductionPreview | null;
    error: string | null;
  }>({
    key: "",
    data: null,
    error: null,
  });

  const parsedBatch = Number(batchCountInput);
  const isValidBatch = Number.isInteger(parsedBatch) && parsedBatch >= 1;
  const activeQueryKey =
    productId && isValidBatch ? `${productId}:${parsedBatch}` : "";

  useEffect(() => {
    if (!activeQueryKey) return;
    let active = true;

    async function fetchPreview() {
      try {
        const data = await previewProduction({
          productId,
          batchCount: parsedBatch,
        });
        if (!active) return;
        setPreviewState({ key: activeQueryKey, data, error: null });
      } catch (err) {
        if (!active) return;
        setPreviewState({
          key: activeQueryKey,
          data: null,
          error: getApiErrorMessage(
            err,
            "Gagal menghitung simulasi kebutuhan bahan baku.",
          ),
        });
      }
    }

    void fetchPreview();

    return () => {
      active = false;
    };
  }, [activeQueryKey, productId, parsedBatch]);

  const loadingPreview =
    Boolean(activeQueryKey) && previewState.key !== activeQueryKey;
  const preview =
    previewState.key === activeQueryKey ? previewState.data : null;
  const previewError =
    previewState.key === activeQueryKey ? previewState.error : null;

  function resetKey() {
    setIdempotencyKey(createIdempotencyKey());
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current || submitting || !preview?.canProduce) return;

    submittingRef.current = true;
    try {
      await onSubmit({
        productId,
        batchCount: parsedBatch,
        addToFinishedStock,
        idempotencyKey,
        notes: notes.trim() || null,
      });
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title="Catat Produksi Baru"
      description="Pilih produk jadi dan jumlah batch. Sistem mengambil resep aktif, memvalidasi stok bahan baku, dan mencatat mutasi secara atomik."
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {/* Pilih Produk & Jumlah Batch */}
        <div className="grid gap-3.5 sm:grid-cols-12">
          <div className="space-y-1.5 sm:col-span-7">
            <Label htmlFor="production-product">
              Produk Jadi (FINISHED_GOOD){" "}
              <span className="text-destructive">*</span>
            </Label>
            <Select
              id="production-product"
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                resetKey();
              }}
              disabled={submitting}
            >
              <option value="">Pilih produk jadi...</option>
              {finishedGoods.map((prod) => {
                const rec = recipeByProductId.get(prod.id);
                const labelSuffix = rec
                  ? rec.isActive
                    ? ` · Resep ${rec.code} (${rec.yieldQuantity} ${prod.unit}/batch)`
                    : ` · Resep Nonaktif`
                  : " · Belum ada resep";
                return (
                  <option key={prod.id} value={prod.id}>
                    {prod.name} ({prod.sku}){labelSuffix}
                  </option>
                );
              })}
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-5">
            <Label htmlFor="production-batch">
              Jumlah Batch <span className="text-destructive">*</span>
            </Label>
            <div className="flex items-center gap-1.5">
              <Input
                id="production-batch"
                type="number"
                inputMode="numeric"
                min={1}
                max={10000}
                step={1}
                value={batchCountInput}
                onChange={(e) => {
                  setBatchCountInput(e.target.value);
                  resetKey();
                }}
                disabled={submitting}
                required
              />
              {[1, 2, 3].map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  variant={parsedBatch === preset ? "default" : "outline"}
                  size="sm"
                  className="px-2.5 tabular-nums"
                  onClick={() => {
                    setBatchCountInput(String(preset));
                    resetKey();
                  }}
                  disabled={submitting}
                >
                  {preset}×
                </Button>
              ))}
            </div>
            {preview?.recipe ? (
              <p className="text-[11px] text-muted-foreground tabular-nums">
                Total hasil:{" "}
                <strong className="text-foreground">
                  {formatNumber(preview.producedQuantity)}{" "}
                  {preview.product.unit}
                </strong>{" "}
                ({formatNumber(preview.batchCount)} batch ×{" "}
                {formatNumber(preview.yieldPerBatch)} {preview.product.unit})
              </p>
            ) : !isValidBatch ? (
              <p className="text-[11px] text-destructive">
                Jumlah batch harus bilangan bulat minimal 1.
              </p>
            ) : null}
          </div>
        </div>

        {/* Toggle Tambah Stok Produk Jadi */}
        <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border bg-secondary/30 p-3 text-xs">
          <input
            type="checkbox"
            checked={addToFinishedStock}
            onChange={(e) => {
              setAddToFinishedStock(e.target.checked);
              resetKey();
            }}
            disabled={submitting}
            className="mt-0.5 size-4 rounded border-input accent-primary"
          />
          <span>
            <span className="font-semibold text-foreground">
              Tambahkan hasil produksi ke stok produk jadi
            </span>
            <span className="mt-0.5 block text-[11px] text-muted-foreground">
              Jika dicentang, stok produk jadi bertambah otomatis sebesar hasil
              produksi dan tercatat pada StockMovement (IN).
            </span>
          </span>
        </label>

        {/* Live Preview Resep, Kebutuhan Bahan & Biaya */}
        {loadingPreview ? (
          <div className="space-y-2">
            <Skeleton className="h-14 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        ) : previewError ? (
          <Alert variant="destructive">
            <AlertTriangle aria-hidden="true" />
            <AlertDescription>{previewError}</AlertDescription>
          </Alert>
        ) : preview ? (
          <div className="space-y-3">
            {/* Banner Status Kesiapan */}
            {preview.canProduce ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-600/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-900 dark:text-emerald-200">
                <span className="flex items-center gap-2 font-semibold">
                  <CheckCircle2
                    className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300"
                    aria-hidden="true"
                  />
                  Stok bahan baku mencukupi &amp; harga lengkap — Siap
                  Diproduksi
                </span>
                {preview.recipe ? (
                  <Badge
                    variant="outline"
                    className="border-emerald-700/30 bg-card text-[10px]"
                  >
                    {preview.recipe.code} · v{preview.recipe.version}
                  </Badge>
                ) : null}
              </div>
            ) : (
              <Alert variant="destructive">
                <XCircle aria-hidden="true" />
                <AlertDescription className="space-y-1">
                  <p className="font-semibold">
                    Produksi tidak dapat diproses saat ini:
                  </p>
                  <ul className="list-disc space-y-0.5 pl-4 text-xs">
                    {preview.blockers.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                  {!preview.recipe ? (
                    <p className="pt-1">
                      <Link
                        href="/dashboard/recipes"
                        className="font-semibold underline underline-offset-4"
                      >
                        Buka halaman Resep Produk
                      </Link>
                    </p>
                  ) : null}
                </AlertDescription>
              </Alert>
            )}

            {/* Estimasi Biaya Produksi */}
            {preview.recipe ? (
              <div className="grid grid-cols-1 gap-2 rounded-xl border bg-secondary/40 p-3 text-xs sm:grid-cols-3">
                <div>
                  <p className="text-muted-foreground">Total Hasil Produksi</p>
                  <p className="mt-0.5 text-sm font-bold text-foreground tabular-nums">
                    {formatNumber(preview.producedQuantity)}{" "}
                    {preview.product.unit}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">
                    Estimasi Total Biaya Bahan
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-foreground tabular-nums">
                    {formatCurrency(preview.estimatedTotalIngredientCost)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">
                    Estimasi HPP / {preview.product.unit}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-primary tabular-nums">
                    {formatCurrency(preview.estimatedUnitProductionCost)}
                  </p>
                </div>
              </div>
            ) : null}

            {/* Tabel Kebutuhan Bahan Baku */}
            {preview.ingredients.length > 0 ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Wheat
                      className="size-3.5 text-amber-700"
                      aria-hidden="true"
                    />
                    Kebutuhan Bahan Baku ({preview.ingredients.length} item)
                  </span>
                  {preview.recipe ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <ChefHat className="size-3" aria-hidden="true" />
                      {preview.recipe.name}
                    </span>
                  ) : null}
                </div>

                <div className="overflow-x-auto rounded-xl border bg-card">
                  <Table className="text-xs">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="px-3">Bahan Baku</TableHead>
                        <TableHead className="px-2 text-right whitespace-nowrap">
                          Butuh
                        </TableHead>
                        <TableHead className="px-2 text-right whitespace-nowrap">
                          Tersedia
                        </TableHead>
                        <TableHead className="px-2 text-right whitespace-nowrap">
                          Biaya
                        </TableHead>
                        <TableHead className="px-3 text-right whitespace-nowrap">
                          Status
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.ingredients.map((ing) => {
                        const rowOk =
                          ing.isStockSufficient &&
                          ing.isActive &&
                          ing.unitMatched &&
                          ing.costSource !== "UNAVAILABLE";
                        return (
                          <TableRow key={ing.ingredientId}>
                            <TableCell className="px-3">
                              <p className="font-medium text-foreground">
                                {ing.ingredientName}
                              </p>
                              <p className="font-mono text-[10px] text-muted-foreground">
                                {ing.ingredientSku} ·{" "}
                                {formatNumber(ing.quantityPerBatch)}{" "}
                                {ing.productBaseUnit}/batch
                              </p>
                            </TableCell>
                            <TableCell className="px-2 text-right font-semibold whitespace-nowrap tabular-nums">
                              {formatNumber(ing.totalQuantityNeeded)}{" "}
                              {ing.productBaseUnit}
                            </TableCell>
                            <TableCell className="px-2 text-right whitespace-nowrap tabular-nums">
                              <span
                                className={
                                  ing.isStockSufficient
                                    ? "text-emerald-700 dark:text-emerald-300"
                                    : "font-semibold text-destructive"
                                }
                              >
                                {formatNumber(ing.availableStock)}{" "}
                                {ing.productBaseUnit}
                              </span>
                              <span className="block text-[10px] text-muted-foreground">
                                {ing.isStockSufficient
                                  ? `Sisa ${formatNumber(ing.stockAfter)}`
                                  : `Kurang ${formatNumber(ing.shortage)}`}
                              </span>
                            </TableCell>
                            <TableCell className="px-2 text-right whitespace-nowrap tabular-nums">
                              {ing.costSource === "UNAVAILABLE" ? (
                                <span className="font-medium text-amber-800 dark:text-amber-300">
                                  Belum ada
                                </span>
                              ) : (
                                <>
                                  <div className="font-medium">
                                    {formatCurrency(ing.estimatedLineCost)}
                                  </div>
                                  <span className="text-[10px] text-muted-foreground">
                                    {formatCurrency(ing.estimatedUnitCost)}/
                                    {ing.productBaseUnit}
                                  </span>
                                </>
                              )}
                            </TableCell>
                            <TableCell className="px-3 text-right whitespace-nowrap">
                              {rowOk ? (
                                <Badge
                                  variant="outline"
                                  className="border-emerald-600/30 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
                                >
                                  Cukup
                                </Badge>
                              ) : !ing.isStockSufficient ? (
                                <Badge
                                  variant="outline"
                                  className="border-destructive/35 bg-destructive/10 text-[10px] text-destructive"
                                >
                                  Kurang
                                </Badge>
                              ) : ing.costSource === "UNAVAILABLE" ? (
                                <Badge
                                  variant="outline"
                                  className="border-amber-600/35 bg-amber-500/15 text-[10px] text-amber-900 dark:text-amber-300"
                                >
                                  Tanpa Harga
                                </Badge>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="border-destructive/35 bg-destructive/10 text-[10px] text-destructive"
                                >
                                  Tidak Valid
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Catatan Produksi */}
        <div className="space-y-1.5">
          <Label htmlFor="production-notes">Catatan produksi (opsional)</Label>
          <Textarea
            id="production-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Shift pagi oven #1, kualitas adonan optimal..."
            rows={2}
            maxLength={1000}
            disabled={submitting}
          />
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button
            type="submit"
            disabled={submitting || loadingPreview || !preview?.canProduce}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Flame aria-hidden="true" />
            )}
            {submitting ? "Memproses Produksi..." : "Catat Produksi"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
