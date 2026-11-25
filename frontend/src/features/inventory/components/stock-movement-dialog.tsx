"use client";

import { useState } from "react";
import {
  ArrowDownCircle,
  ArrowRight,
  ArrowUpCircle,
  LoaderCircle,
  Save,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatNumber } from "@/lib/format";
import type {
  InventoryProductItem,
  ManualStockAction,
  StockAdjustmentPayload,
  StockInPayload,
  StockOutPayload,
  StockWastePayload,
} from "@/types/inventory";
import type { SupplierItem } from "@/types/supplier";

interface StockMovementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: ManualStockAction;
  initialProductId?: string | null;
  products: InventoryProductItem[];
  suppliers: SupplierItem[];
  submitting: boolean;
  error?: string | null;
  onSubmitIn: (input: StockInPayload) => Promise<void>;
  onSubmitOut: (input: StockOutPayload) => Promise<void>;
  onSubmitAdjustment: (input: StockAdjustmentPayload) => Promise<void>;
  onSubmitWaste: (input: StockWastePayload) => Promise<void>;
}

const modeConfig: Record<
  ManualStockAction,
  {
    title: string;
    description: string;
    submitLabel: string;
    notesLabel: string;
    notesPlaceholder: string;
    notesRequired: boolean;
    icon: typeof ArrowDownCircle;
    badgeClass: string;
  }
> = {
  IN: {
    title: "Catat Stok Masuk",
    description:
      "Tambahkan stok produk hasil produksi atau pengiriman dari supplier.",
    submitLabel: "Simpan Stok Masuk",
    notesLabel: "Catatan penerimaan (opsional)",
    notesPlaceholder: "Contoh: Batch panggang pagi / Surat jalan SJ-019",
    notesRequired: false,
    icon: ArrowDownCircle,
    badgeClass: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  OUT: {
    title: "Catat Stok Keluar",
    description:
      "Catat pengeluaran stok non-kasir (mis. tester, pesanan khusus, atau pemindahan). Stok tidak dapat menjadi negatif.",
    submitLabel: "Simpan Stok Keluar",
    notesLabel: "Alasan pengeluaran stok",
    notesPlaceholder: "Contoh: Pengambilan untuk sampel display / pesanan event",
    notesRequired: true,
    icon: ArrowUpCircle,
    badgeClass: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
  ADJUSTMENT: {
    title: "Penyesuaian Stok (Stock Opname)",
    description:
      "Koreksi jumlah stok aktual berdasarkan penghitungan fisik. Stok sebelum dan sesudah akan dicatat otomatis.",
    submitLabel: "Simpan Penyesuaian",
    notesLabel: "Alasan penyesuaian stok",
    notesPlaceholder: "Contoh: Hasil stock opname sore, selisih hitung 2 pcs",
    notesRequired: true,
    icon: SlidersHorizontal,
    badgeClass: "bg-primary/15 text-primary",
  },
  WASTE: {
    title: "Catat Waste / Kedaluwarsa",
    description:
      "Catat produk rusak, basi, atau melewati masa jual agar stok toko tetap akurat.",
    submitLabel: "Simpan Waste",
    notesLabel: "Alasan waste / kedaluwarsa",
    notesPlaceholder:
      "Contoh: Lewat batas kesegaran harian / kemasan penyok / produk basi",
    notesRequired: true,
    icon: Trash2,
    badgeClass: "bg-destructive/15 text-destructive",
  },
};

const wastePresets = [
  "Lewat batas kesegaran harian",
  "Produk kedaluwarsa / basi",
  "Produk rusak / cacat kemasan",
];

export function StockMovementDialog(props: StockMovementDialogProps) {
  if (!props.open) return null;

  return (
    <StockMovementFormContent
      key={`${props.mode}-${props.initialProductId ?? "any"}`}
      {...props}
    />
  );
}

function StockMovementFormContent({
  onOpenChange,
  mode,
  initialProductId,
  products,
  suppliers,
  submitting,
  error,
  onSubmitIn,
  onSubmitOut,
  onSubmitAdjustment,
  onSubmitWaste,
}: StockMovementDialogProps) {
  const cfg = modeConfig[mode];
  const defaultProduct =
    products.find((p) => p.id === initialProductId) ?? products[0] ?? null;

  const [productId, setProductId] = useState(defaultProduct?.id ?? "");
  const [supplierId, setSupplierId] = useState(
    defaultProduct?.supplier?.id ?? "",
  );
  const [quantity, setQuantity] = useState("1");
  const [newStock, setNewStock] = useState(
    defaultProduct ? String(defaultProduct.stock) : "0",
  );
  const [unitCost, setUnitCost] = useState(
    defaultProduct?.costPrice !== null && defaultProduct?.costPrice !== undefined
      ? String(defaultProduct.costPrice)
      : "",
  );
  const [notes, setNotes] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const selectedProduct = products.find((p) => p.id === productId) ?? null;

  function clearError(field: string) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function handleProductChange(nextId: string) {
    setProductId(nextId);
    clearError("productId");
    const target = products.find((p) => p.id === nextId);
    if (target) {
      if (mode === "ADJUSTMENT") {
        setNewStock(String(target.stock));
      }
      if (mode === "IN") {
        setSupplierId(target.supplier?.id ?? "");
        setUnitCost(
          target.costPrice !== null && target.costPrice !== undefined
            ? String(target.costPrice)
            : "",
        );
      }
    }
  }

  // Hitung pratinjau stok sebelum -> sesudah
  const currentStock = selectedProduct?.stock ?? 0;
  let previewAfter: number | null = null;
  let previewInvalidNegative = false;

  if (selectedProduct) {
    if (mode === "IN") {
      const q = Number(quantity);
      if (Number.isInteger(q) && q > 0) {
        previewAfter = currentStock + q;
      }
    } else if (mode === "OUT" || mode === "WASTE") {
      const q = Number(quantity);
      if (Number.isInteger(q) && q > 0) {
        previewAfter = currentStock - q;
        previewInvalidNegative = previewAfter < 0;
      }
    } else if (mode === "ADJUSTMENT") {
      const target = Number(newStock);
      if (Number.isInteger(target) && target >= 0) {
        previewAfter = target;
      }
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    const trimmedNotes = notes.trim();

    if (!productId || !selectedProduct) {
      nextErrors.productId = "Produk wajib dipilih.";
    }

    if (mode === "ADJUSTMENT") {
      const parsedNew = Number(newStock);
      if (!Number.isInteger(parsedNew) || parsedNew < 0) {
        nextErrors.newStock = "Jumlah stok baru harus bilangan bulat >= 0.";
      } else if (selectedProduct && parsedNew === selectedProduct.stock) {
        nextErrors.newStock =
          "Jumlah stok baru sama dengan stok saat ini. Masukkan angka koreksi yang berbeda.";
      }
    } else {
      const parsedQty = Number(quantity);
      if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
        nextErrors.quantity = "Jumlah harus berupa bilangan bulat lebih dari 0.";
      } else if (
        (mode === "OUT" || mode === "WASTE") &&
        selectedProduct &&
        parsedQty > selectedProduct.stock
      ) {
        nextErrors.quantity = `Melebihi stok tersedia (${selectedProduct.stock} ${selectedProduct.unit}). Stok tidak boleh menjadi negatif.`;
      }
    }

    if (mode === "IN" && unitCost.trim() !== "") {
      const parsedCost = Number(unitCost);
      if (!Number.isFinite(parsedCost) || parsedCost < 0) {
        nextErrors.unitCost = "Harga beli satuan tidak boleh negatif.";
      }
    }

    if (cfg.notesRequired && trimmedNotes.length < 3) {
      nextErrors.notes = `${cfg.notesLabel} wajib diisi minimal 3 karakter.`;
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (mode === "IN") {
      await onSubmitIn({
        productId,
        supplierId: supplierId || null,
        quantity: Number(quantity),
        unitCost: unitCost.trim() !== "" ? Number(unitCost) : null,
        notes: trimmedNotes || null,
      });
    } else if (mode === "OUT") {
      await onSubmitOut({
        productId,
        quantity: Number(quantity),
        notes: trimmedNotes,
      });
    } else if (mode === "ADJUSTMENT") {
      await onSubmitAdjustment({
        productId,
        newStock: Number(newStock),
        notes: trimmedNotes,
      });
    } else {
      await onSubmitWaste({
        productId,
        quantity: Number(quantity),
        notes: trimmedNotes,
      });
    }
  }

  const ModeIcon = cfg.icon;

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title={cfg.title}
      description={cfg.description}
      size="md"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {/* Pilih Produk */}
        <div className="space-y-1.5">
          <Label htmlFor="stock-product">
            Produk <span className="text-destructive">*</span>
          </Label>
          <Select
            id="stock-product"
            value={productId}
            onChange={(e) => handleProductChange(e.target.value)}
            aria-invalid={Boolean(fieldErrors.productId)}
            disabled={submitting}
          >
            <option value="">Pilih produk...</option>
            {products.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({item.sku}) — Stok: {item.stock} {item.unit}
              </option>
            ))}
          </Select>
          {fieldErrors.productId ? (
            <p className="text-xs text-destructive">{fieldErrors.productId}</p>
          ) : null}
        </div>

        {/* Supplier & Harga Beli (khusus Stok Masuk) */}
        {mode === "IN" ? (
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="stock-supplier">Supplier (opsional)</Label>
              <Select
                id="stock-supplier"
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                disabled={submitting}
              >
                <option value="">Produksi internal / tanpa supplier</option>
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name}
                    {!sup.isActive ? " (Nonaktif)" : ""}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="stock-unit-cost">
                Harga beli satuan (Rp, opsional)
              </Label>
              <Input
                id="stock-unit-cost"
                type="number"
                inputMode="numeric"
                min={0}
                step={100}
                value={unitCost}
                onChange={(e) => {
                  setUnitCost(e.target.value);
                  clearError("unitCost");
                }}
                placeholder="Mengikuti harga modal"
                aria-invalid={Boolean(fieldErrors.unitCost)}
                disabled={submitting}
              />
              {fieldErrors.unitCost ? (
                <p className="text-xs text-destructive">
                  {fieldErrors.unitCost}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Jumlah / Stok Aktual Baru */}
        {mode === "ADJUSTMENT" ? (
          <div className="space-y-1.5">
            <Label htmlFor="stock-new-value">
              Jumlah stok aktual baru ({selectedProduct?.unit ?? "unit"}){" "}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="stock-new-value"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={newStock}
              onChange={(e) => {
                setNewStock(e.target.value);
                clearError("newStock");
              }}
              aria-invalid={Boolean(fieldErrors.newStock)}
              disabled={submitting}
              required
            />
            {fieldErrors.newStock ? (
              <p className="text-xs text-destructive">{fieldErrors.newStock}</p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor="stock-quantity">
              Jumlah ({selectedProduct?.unit ?? "unit"}){" "}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="stock-quantity"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={quantity}
              onChange={(e) => {
                setQuantity(e.target.value);
                clearError("quantity");
              }}
              aria-invalid={Boolean(fieldErrors.quantity)}
              disabled={submitting}
              required
            />
            {fieldErrors.quantity ? (
              <p className="text-xs text-destructive">{fieldErrors.quantity}</p>
            ) : null}
          </div>
        )}

        {/* Pratinjau Perubahan Stok */}
        {selectedProduct ? (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              previewInvalidNegative
                ? "border-destructive/40 bg-destructive/5"
                : "bg-secondary/45"
            }`}
          >
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className={`flex size-6 items-center justify-center rounded-md ${cfg.badgeClass}`}
              >
                <ModeIcon className="size-3.5" aria-hidden="true" />
              </span>
              Perubahan stok {selectedProduct.name}:
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
              <span>
                {formatNumber(currentStock)} {selectedProduct.unit}
              </span>
              <ArrowRight
                className="size-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <span
                className={
                  previewInvalidNegative
                    ? "text-destructive"
                    : previewAfter !== null && previewAfter <= selectedProduct.minStock
                      ? "text-amber-700 dark:text-amber-300"
                      : "text-emerald-700 dark:text-emerald-300"
                }
              >
                {previewAfter !== null
                  ? `${formatNumber(previewAfter)} ${selectedProduct.unit}`
                  : "—"}
              </span>
            </span>
          </div>
        ) : null}

        {/* Alasan / Catatan */}
        <div className="space-y-1.5">
          <Label htmlFor="stock-notes">
            {cfg.notesLabel}{" "}
            {cfg.notesRequired ? (
              <span className="text-destructive">*</span>
            ) : null}
          </Label>
          <Textarea
            id="stock-notes"
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              clearError("notes");
            }}
            placeholder={cfg.notesPlaceholder}
            rows={3}
            maxLength={500}
            aria-invalid={Boolean(fieldErrors.notes)}
            disabled={submitting}
            required={cfg.notesRequired}
          />
          {fieldErrors.notes ? (
            <p className="text-xs text-destructive">{fieldErrors.notes}</p>
          ) : mode === "WASTE" ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-muted-foreground">
                Alasan cepat:
              </span>
              {wastePresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setNotes(preset);
                    clearError("notes");
                  }}
                  className="rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-secondary"
                >
                  {preset}
                </button>
              ))}
            </div>
          ) : null}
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
            variant={mode === "WASTE" ? "destructive" : "default"}
            disabled={submitting || previewInvalidNegative}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Save aria-hidden="true" />
            )}
            {submitting ? "Menyimpan..." : cfg.submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
