"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  LoaderCircle,
  Plus,
  Save,
  Trash2,
  Wheat,
} from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { ProductItem } from "@/types/product";
import type {
  CreateRecipePayload,
  RecipeRecord,
  UpdateRecipePayload,
} from "@/types/recipe";

interface IngredientRowDraft {
  key: string;
  ingredientId: string;
  quantity: string;
  notes: string;
}

interface RecipeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: RecipeRecord | null;
  finishedGoods: ProductItem[];
  rawMaterials: ProductItem[];
  existingRecipeProductIds: string[];
  submitting: boolean;
  error?: string | null;
  onSubmit: (
    payload: CreateRecipePayload | UpdateRecipePayload,
    recipeId?: string,
  ) => Promise<void>;
}

let rowCounter = 1;
function nextRowKey() {
  rowCounter += 1;
  return `ing-row-${rowCounter}`;
}

export function RecipeFormDialog(props: RecipeFormDialogProps) {
  if (!props.open) return null;

  return (
    <RecipeFormContent key={props.initial?.id ?? "new-recipe"} {...props} />
  );
}

function RecipeFormContent({
  onOpenChange,
  initial,
  finishedGoods,
  rawMaterials,
  existingRecipeProductIds,
  submitting,
  error,
  onSubmit,
}: RecipeFormDialogProps) {
  const isEditing = Boolean(initial);
  const usedProductSet = useMemo(
    () => new Set(existingRecipeProductIds),
    [existingRecipeProductIds],
  );

  const availableFinishedGoods = useMemo(
    () =>
      finishedGoods.filter(
        (p) => !usedProductSet.has(p.id) || p.id === initial?.productId,
      ),
    [finishedGoods, usedProductSet, initial?.productId],
  );

  const rawMaterialMap = useMemo(
    () => new Map(rawMaterials.map((rm) => [rm.id, rm])),
    [rawMaterials],
  );

  const [productId, setProductId] = useState(
    initial?.productId ?? availableFinishedGoods[0]?.id ?? "",
  );
  const [name, setName] = useState(() => {
    if (initial) return initial.name;
    const first = availableFinishedGoods[0];
    return first ? `Resep ${first.name}` : "";
  });
  const [yieldQuantity, setYieldQuantity] = useState(
    initial ? String(initial.yieldQuantity) : "1",
  );
  const [isActive, setIsActive] = useState(initial ? initial.isActive : true);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [rows, setRows] = useState<IngredientRowDraft[]>(() => {
    if (initial && initial.items.length > 0) {
      return initial.items.map((item) => ({
        key: nextRowKey(),
        ingredientId: item.ingredientId,
        quantity: String(item.quantity),
        notes: item.notes ?? "",
      }));
    }
    return [
      {
        key: nextRowKey(),
        ingredientId: rawMaterials[0]?.id ?? "",
        quantity: "100",
        notes: "",
      },
    ];
  });

  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedProduct = useMemo(
    () =>
      finishedGoods.find((p) => p.id === productId) ??
      (initial
        ? {
            id: initial.product.id,
            name: initial.product.name,
            sku: initial.product.sku,
            unit: initial.product.unit,
            sellingPrice: initial.product.sellingPrice,
          }
        : null),
    [finishedGoods, productId, initial],
  );

  function handleProductChange(nextProductId: string) {
    const prevProduct = finishedGoods.find((p) => p.id === productId);
    const nextProduct = finishedGoods.find((p) => p.id === nextProductId);
    setProductId(nextProductId);
    setValidationError(null);

    if (
      !isEditing &&
      nextProduct &&
      (!name.trim() ||
        (prevProduct && name.trim() === `Resep ${prevProduct.name}`))
    ) {
      setName(`Resep ${nextProduct.name}`);
    }
  }

  function addIngredientRow() {
    const picked = new Set(rows.map((r) => r.ingredientId));
    const nextMaterial = rawMaterials.find((rm) => !picked.has(rm.id));
    setRows((prev) => [
      ...prev,
      {
        key: nextRowKey(),
        ingredientId: nextMaterial?.id ?? "",
        quantity: "50",
        notes: "",
      },
    ]);
    setValidationError(null);
  }

  function updateRow(
    key: string,
    patch: Partial<Omit<IngredientRowDraft, "key">>,
  ) {
    setRows((prev) =>
      prev.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
    setValidationError(null);
  }

  function removeRow(key: string) {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((row) => row.key !== key));
    setValidationError(null);
  }

  const parsedYield = Number(yieldQuantity);
  const estimatedBatchCost = useMemo(() => {
    return rows.reduce((sum, row) => {
      const mat = rawMaterialMap.get(row.ingredientId);
      const qty = Number(row.quantity);
      if (!mat || !Number.isFinite(qty) || qty <= 0) return sum;
      return sum + qty * Number(mat.costPrice ?? 0);
    }, 0);
  }, [rows, rawMaterialMap]);

  const missingPriceRowsCount = useMemo(
    () =>
      rows.filter((row) => {
        const mat = rawMaterialMap.get(row.ingredientId);
        return Boolean(mat && Number(mat.costPrice ?? 0) <= 0);
      }).length,
    [rows, rawMaterialMap],
  );

  const estimatedUnitHpp =
    Number.isFinite(parsedYield) && parsedYield > 0
      ? Math.round((estimatedBatchCost / parsedYield) * 100) / 100
      : 0;
  const sellingPrice = selectedProduct ? Number(selectedProduct.sellingPrice) : 0;
  const estimatedMargin = sellingPrice - estimatedUnitHpp;
  const estimatedMarginPct =
    sellingPrice > 0 ? Math.round((estimatedMargin / sellingPrice) * 100) : 0;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    if (!isEditing && !productId) {
      setValidationError("Pilih produk jadi yang akan dibuatkan resep.");
      return;
    }

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setValidationError("Nama resep minimal 2 karakter.");
      return;
    }

    if (!Number.isInteger(parsedYield) || parsedYield <= 0) {
      setValidationError("Hasil per batch harus berupa bilangan bulat minimal 1.");
      return;
    }

    if (rows.length === 0) {
      setValidationError("Resep wajib memiliki minimal 1 bahan baku.");
      return;
    }

    const seen = new Set<string>();
    const items: Array<{
      ingredientId: string;
      quantity: number;
      unit: string;
      notes: string | null;
    }> = [];

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row.ingredientId) {
        setValidationError(`Baris bahan ke-${i + 1}: pilih bahan baku.`);
        return;
      }
      if (seen.has(row.ingredientId)) {
        setValidationError(
          "Bahan baku yang sama tidak boleh diduplikasi dalam satu resep.",
        );
        return;
      }
      seen.add(row.ingredientId);

      const qty = Number(row.quantity);
      if (!Number.isInteger(qty) || qty <= 0) {
        setValidationError(
          `Baris bahan ke-${i + 1}: takaran wajib bilangan bulat lebih dari 0.`,
        );
        return;
      }

      const mat = rawMaterialMap.get(row.ingredientId);
      const fallbackItem = initial?.items.find(
        (it) => it.ingredientId === row.ingredientId,
      );
      const unit = mat?.unit ?? fallbackItem?.unit ?? "";
      if (!unit) {
        setValidationError(
          `Baris bahan ke-${i + 1}: satuan dasar bahan baku tidak valid.`,
        );
        return;
      }

      items.push({
        ingredientId: row.ingredientId,
        quantity: qty,
        unit,
        notes: row.notes.trim() || null,
      });
    }

    if (isEditing && initial) {
      await onSubmit(
        {
          name: trimmedName,
          yieldQuantity: parsedYield,
          notes: notes.trim() || null,
          isActive,
          items,
        },
        initial.id,
      );
    } else {
      await onSubmit({
        productId,
        name: trimmedName,
        yieldQuantity: parsedYield,
        notes: notes.trim() || null,
        isActive,
        items,
      });
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title={
        isEditing
          ? `Edit Resep · ${initial?.code} (v${initial?.version})`
          : "Buat Resep Produk Baru"
      }
      description={
        isEditing
          ? "Perubahan resep otomatis menaikkan versi resep tanpa mengubah riwayat produksi sebelumnya."
          : "Tentukan komposisi bahan baku untuk satu produk jadi GANZU BAKERY."
      }
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error || validationError ? (
          <Alert variant="destructive">
            <AlertDescription>{validationError ?? error}</AlertDescription>
          </Alert>
        ) : null}

        {rawMaterials.length === 0 ? (
          <Alert>
            <AlertTriangle aria-hidden="true" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span>
                Belum ada produk bertipe <strong>Bahan Baku</strong> yang aktif.
                Tambahkan bahan baku terlebih dahulu di halaman Produk.
              </span>
              <Link
                href="/dashboard/products"
                className="font-semibold text-primary underline underline-offset-4"
              >
                Buka Manajemen Produk
              </Link>
            </AlertDescription>
          </Alert>
        ) : null}

        {/* Informasi Resep */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="recipe-product">
              Produk Jadi (POS) <span className="text-destructive">*</span>
            </Label>
            {isEditing && initial ? (
              <div className="flex items-center justify-between rounded-lg border bg-secondary/45 px-3 py-2 text-sm">
                <span className="font-medium text-foreground">
                  {initial.product.name}{" "}
                  <span className="font-mono text-xs text-muted-foreground">
                    ({initial.product.sku})
                  </span>
                </span>
                <Badge variant="outline" className="text-[11px]">
                  Terkunci · {formatCurrency(initial.product.sellingPrice)}/
                  {initial.product.unit}
                </Badge>
              </div>
            ) : (
              <Select
                id="recipe-product"
                value={productId}
                onChange={(e) => handleProductChange(e.target.value)}
                disabled={submitting}
              >
                <option value="">Pilih produk jadi...</option>
                {finishedGoods.map((prod) => {
                  const alreadyHas = usedProductSet.has(prod.id);
                  return (
                    <option key={prod.id} value={prod.id} disabled={alreadyHas}>
                      {prod.name} ({prod.sku}) ·{" "}
                      {formatCurrency(prod.sellingPrice)}/{prod.unit}
                      {alreadyHas ? " — Sudah punya resep" : ""}
                    </option>
                  );
                })}
              </Select>
            )}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="recipe-name">
              Nama resep <span className="text-destructive">*</span>
            </Label>
            <Input
              id="recipe-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setValidationError(null);
              }}
              placeholder="Contoh: Resep Classic Butter Croissant"
              maxLength={150}
              disabled={submitting}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="recipe-yield">
              Hasil per batch ({selectedProduct?.unit ?? "pcs"}){" "}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="recipe-yield"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={yieldQuantity}
              onChange={(e) => {
                setYieldQuantity(e.target.value);
                setValidationError(null);
              }}
              disabled={submitting}
              required
            />
            <p className="text-[11px] text-muted-foreground">
              Jumlah {selectedProduct?.unit ?? "unit"} produk jadi yang
              dihasilkan dari 1 batch resep ini.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="recipe-status">Status resep</Label>
            <Select
              id="recipe-status"
              value={isActive ? "true" : "false"}
              onChange={(e) => setIsActive(e.target.value === "true")}
              disabled={submitting}
            >
              <option value="true">Aktif</option>
              <option value="false">Nonaktif</option>
            </Select>
          </div>
        </div>

        {/* Daftar Bahan Baku */}
        <div className="space-y-2.5 rounded-xl border bg-secondary/25 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Wheat className="size-4 text-amber-700" aria-hidden="true" />
                Komposisi Bahan Baku <span className="text-destructive">*</span>
              </p>
              <p className="text-[11px] text-muted-foreground">
                Hanya menampilkan produk bertipe Bahan Baku yang aktif. Satuan
                otomatis mengikuti satuan dasar masing-masing bahan.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addIngredientRow}
              disabled={
                submitting ||
                rawMaterials.length === 0 ||
                rows.length >= rawMaterials.length
              }
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Tambah Bahan
            </Button>
          </div>

          {rawMaterials.length === 0 ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div className="space-y-1.5 text-xs">
                  <p className="text-sm font-semibold">Belum Ada Data Bahan Baku</p>
                  <p className="leading-relaxed text-muted-foreground dark:text-amber-200/80">
                    Resep memerlukan produk bertipe <strong>Bahan Baku</strong> (seperti Tepung, Mentega, Gula, Choco Chips).
                    Saat ini seluruh produk di database bertipe <strong>Produk Jadi</strong>.
                  </p>
                  <div>
                    <Link
                      href="/dashboard/products"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-800 transition"
                      onClick={() => onOpenChange(false)}
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      Tambah Bahan Baku di Menu Produk
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {rows.map((row, idx) => {
                const selectedMat = rawMaterialMap.get(row.ingredientId);
                const pickedByOthers = new Set(
                  rows
                    .filter((r) => r.key !== row.key && r.ingredientId)
                    .map((r) => r.ingredientId),
                );
                const qtyNum = Number(row.quantity);
                const lineEstCost =
                  selectedMat && Number.isFinite(qtyNum) && qtyNum > 0
                    ? qtyNum * Number(selectedMat.costPrice ?? 0)
                    : 0;

                return (
                  <div
                    key={row.key}
                    className="grid gap-2.5 rounded-xl border bg-card p-3 sm:grid-cols-12"
                  >
                    <div className="space-y-1 sm:col-span-5">
                      <Label
                        htmlFor={`ing-select-${row.key}`}
                        className="text-[11px] text-muted-foreground"
                      >
                        Bahan baku #{idx + 1}
                      </Label>
                      <Select
                        id={`ing-select-${row.key}`}
                        value={row.ingredientId}
                        onChange={(e) =>
                          updateRow(row.key, { ingredientId: e.target.value })
                        }
                        disabled={submitting}
                      >
                        <option value="">Pilih bahan baku...</option>
                        {rawMaterials.map((rm) => (
                          <option
                            key={rm.id}
                            value={rm.id}
                            disabled={pickedByOthers.has(rm.id)}
                          >
                            {rm.name} ({rm.sku}) · Stok {formatNumber(rm.stock)}{" "}
                            {rm.unit}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <Label
                        htmlFor={`ing-qty-${row.key}`}
                        className="text-[11px] text-muted-foreground"
                      >
                        Takaran
                      </Label>
                      <Input
                        id={`ing-qty-${row.key}`}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1}
                        value={row.quantity}
                        onChange={(e) =>
                          updateRow(row.key, { quantity: e.target.value })
                        }
                        disabled={submitting}
                        required
                      />
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-[11px] text-muted-foreground">
                        Satuan Dasar
                      </Label>
                      <div className="flex h-9 items-center rounded-md border bg-secondary/45 px-2.5 text-xs font-medium text-foreground">
                        {selectedMat?.unit ?? "—"}
                      </div>
                    </div>

                    <div className="space-y-1 sm:col-span-2">
                      <Label className="text-[11px] text-muted-foreground">
                        Est. Biaya
                      </Label>
                      <div className="flex h-9 items-center justify-end rounded-md border bg-secondary/30 px-2.5 text-xs font-semibold tabular-nums">
                        {formatCurrency(lineEstCost)}
                      </div>
                    </div>

                    <div className="flex items-end justify-end sm:col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-9 text-destructive hover:text-destructive"
                        onClick={() => removeRow(row.key)}
                        disabled={submitting || rows.length <= 1}
                        aria-label={`Hapus bahan baris ${idx + 1}`}
                        title="Hapus baris"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>

                    <div className="sm:col-span-12">
                      <Input
                        value={row.notes}
                        onChange={(e) =>
                          updateRow(row.key, { notes: e.target.value })
                        }
                        placeholder="Catatan takaran opsional (mis. diayak halus, suhu ruang)..."
                        maxLength={500}
                        className="h-8 text-xs"
                        disabled={submitting}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Ringkasan Estimasi HPP Live */}
        <div className="space-y-2 rounded-xl border bg-secondary/40 p-3.5 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <p className="text-muted-foreground">Estimasi Biaya / Batch</p>
              <p className="mt-0.5 text-sm font-bold text-foreground tabular-nums">
                {formatCurrency(estimatedBatchCost)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">
                Estimasi HPP / {selectedProduct?.unit ?? "unit"}
              </p>
              <p className="mt-0.5 text-sm font-bold text-primary tabular-nums">
                {formatCurrency(estimatedUnitHpp)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">
                Estimasi Margin vs Harga Jual
              </p>
              <p
                className={`mt-0.5 text-sm font-bold tabular-nums ${
                  estimatedMargin >= 0
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-destructive"
                }`}
              >
                {formatCurrency(estimatedMargin)} ({estimatedMarginPct}%)
              </p>
            </div>
          </div>
          {missingPriceRowsCount > 0 ? (
            <p className="flex items-center gap-1.5 border-t border-border/60 pt-2 text-[11px] text-amber-800 dark:text-amber-300">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {missingPriceRowsCount} bahan baku belum memiliki harga modal
                (&gt; Rp 0). Estimasi HPP bersifat sementara hingga harga beli
                atau modal diisi.
              </span>
            </p>
          ) : null}
        </div>

        {/* Catatan Umum */}
        <div className="space-y-1.5">
          <Label htmlFor="recipe-notes">Catatan produksi / panduan resep</Label>
          <Textarea
            id="recipe-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Contoh: Panggang suhu 190°C selama 18 menit hingga kuning keemasan..."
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
            disabled={submitting || rawMaterials.length === 0}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Save aria-hidden="true" />
            )}
            {submitting
              ? "Menyimpan..."
              : isEditing
                ? "Simpan Perubahan Resep"
                : "Simpan Resep"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
