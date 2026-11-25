"use client";

import { useMemo, useRef, useState } from "react";
import { LoaderCircle, Plus, Trash2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatCurrency } from "@/lib/format";
import type { ProductItem } from "@/types/product";
import type {
  CreatePurchasePayload,
  PurchaseRecord,
  UpdatePurchasePayload,
} from "@/types/purchase";
import type { SupplierItem } from "@/types/supplier";

interface LineDraft {
  key: string;
  productId: string;
  orderedQuantity: string;
  unitCost: string;
  notes: string;
}

function todayDateInput(): string {
  const now = new Date();
  const jakarta = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return jakarta.toISOString().slice(0, 10);
}

function isoToJakartaDateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const jakarta = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return jakarta.toISOString().slice(0, 10);
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `po-${crypto.randomUUID()}`;
  }
  return `po-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface PurchaseFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: PurchaseRecord | null;
  suppliers: SupplierItem[];
  products: ProductItem[];
  submitting: boolean;
  error: string | null;
  onCreate: (payload: CreatePurchasePayload) => Promise<void>;
  onUpdate: (id: string, payload: UpdatePurchasePayload) => Promise<void>;
}

export function PurchaseFormDialog({
  open,
  onOpenChange,
  editing,
  suppliers,
  products,
  submitting,
  error,
  onCreate,
  onUpdate,
}: PurchaseFormDialogProps) {
  const isEdit = Boolean(editing);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(generateIdempotencyKey());

  const activeSuppliers = useMemo(
    () =>
      suppliers.filter(
        (s) => s.isActive || (editing && s.id === editing.supplierId),
      ),
    [suppliers, editing],
  );

  const [supplierId, setSupplierId] = useState(
    () => editing?.supplierId ?? activeSuppliers[0]?.id ?? "",
  );
  const [status, setStatus] = useState<"DRAFT" | "ORDERED">(() =>
    editing ? (editing.status === "DRAFT" ? "DRAFT" : "ORDERED") : "ORDERED",
  );
  const [purchaseDate, setPurchaseDate] = useState(() =>
    editing
      ? isoToJakartaDateInput(editing.purchaseDate) || todayDateInput()
      : todayDateInput(),
  );
  const [expectedDate, setExpectedDate] = useState(() =>
    editing ? isoToJakartaDateInput(editing.expectedDate) : "",
  );
  const [notes, setNotes] = useState(() => editing?.notes ?? "");
  const [lines, setLines] = useState<LineDraft[]>(() => {
    if (editing) {
      return editing.items.map((item, idx) => ({
        key: `edit-${item.id}-${idx}`,
        productId: item.productId,
        orderedQuantity: String(item.orderedQuantity),
        unitCost: String(item.unitCost),
        notes: item.notes ?? "",
      }));
    }
    const firstProduct = products[0];
    return [
      {
        key: `new-0`,
        productId: firstProduct?.id ?? "",
        orderedQuantity: "10",
        unitCost:
          firstProduct && firstProduct.costPrice !== null
            ? String(firstProduct.costPrice)
            : "0",
        notes: "",
      },
    ];
  });
  const [localError, setLocalError] = useState<string | null>(null);

  const productMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products],
  );

  const computedTotal = useMemo(() => {
    return lines.reduce((sum, line) => {
      const qty = Number(line.orderedQuantity);
      const cost = Number(line.unitCost);
      if (!Number.isFinite(qty) || !Number.isFinite(cost) || qty <= 0 || cost < 0) {
        return sum;
      }
      return sum + qty * cost;
    }, 0);
  }, [lines]);

  function handleAddLine() {
    const usedIds = new Set(lines.map((l) => l.productId));
    const nextProduct = products.find((p) => !usedIds.has(p.id)) ?? products[0];
    setLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length}`,
        productId: nextProduct?.id ?? "",
        orderedQuantity: "1",
        unitCost:
          nextProduct && nextProduct.costPrice !== null
            ? String(nextProduct.costPrice)
            : "0",
        notes: "",
      },
    ]);
  }

  function handleRemoveLine(key: string) {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  }

  function handleProductChange(key: string, nextProductId: string) {
    const prod = productMap.get(nextProductId);
    setLines((prev) =>
      prev.map((l) =>
        l.key === key
          ? {
              ...l,
              productId: nextProductId,
              unitCost:
                prod && prod.costPrice !== null
                  ? String(prod.costPrice)
                  : l.unitCost,
            }
          : l,
      ),
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || submittingRef.current) return;
    setLocalError(null);

    if (!supplierId) {
      setLocalError("Pilih supplier terlebih dahulu.");
      return;
    }

    if (lines.length === 0) {
      setLocalError("Minimal 1 produk harus ditambahkan.");
      return;
    }

    const seen = new Set<string>();
    const parsedItems: CreatePurchasePayload["items"] = [];

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]!;
      if (!line.productId) {
        setLocalError(`Baris produk #${i + 1} belum memilih produk.`);
        return;
      }
      if (seen.has(line.productId)) {
        setLocalError(
          "Produk duplikat dalam satu pembelian tidak diizinkan. Gabungkan kuantitas pada baris yang sama.",
        );
        return;
      }
      seen.add(line.productId);

      const qty = Number(line.orderedQuantity);
      const cost = Number(line.unitCost);
      if (!Number.isInteger(qty) || qty <= 0) {
        setLocalError(`Kuantitas baris #${i + 1} harus bilangan bulat minimal 1.`);
        return;
      }
      if (!Number.isFinite(cost) || cost < 0) {
        setLocalError(`Harga beli baris #${i + 1} tidak boleh negatif.`);
        return;
      }
      parsedItems.push({
        productId: line.productId,
        orderedQuantity: qty,
        unitCost: cost,
        notes: line.notes.trim() || null,
      });
    }

    submittingRef.current = true;
    try {
      if (editing) {
        await onUpdate(editing.id, {
          supplierId,
          purchaseDate: purchaseDate || null,
          expectedDate: expectedDate || null,
          notes: notes.trim() || null,
          items: parsedItems,
        });
      } else {
        await onCreate({
          idempotencyKey: idempotencyKeyRef.current,
          supplierId,
          status,
          purchaseDate: purchaseDate || null,
          expectedDate: expectedDate || null,
          notes: notes.trim() || null,
          items: parsedItems,
        });
      }
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={
        isEdit
          ? `Edit Pembelian ${editing?.purchaseNumber ?? ""}`
          : "Buat Transaksi Pembelian Baru"
      }
      description="Stok tidak bertambah saat pembelian dibuat (DRAFT/ORDERED). Stok hanya bertambah saat penerimaan barang dicatat."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {localError || error ? (
          <Alert variant="destructive">
            <AlertDescription>{localError ?? error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="purchase-supplier">Supplier *</Label>
            <Select
              id="purchase-supplier"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              disabled={submitting}
            >
              <option value="">-- Pilih Supplier --</option>
              {activeSuppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {!s.isActive ? " (Nonaktif)" : ""}
                </option>
              ))}
            </Select>
          </div>

          {!isEdit ? (
            <div className="space-y-1.5">
              <Label htmlFor="purchase-status">Status Awal *</Label>
              <Select
                id="purchase-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as "DRAFT" | "ORDERED")
                }
                disabled={submitting}
              >
                <option value="DRAFT">DRAFT (Konsep, belum dipesan)</option>
                <option value="ORDERED">
                  ORDERED (Sudah dipesan ke supplier)
                </option>
              </Select>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>Status Saat Ini</Label>
              <Input value={editing?.status ?? ""} disabled />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="purchase-date">Tanggal Pembelian</Label>
            <Input
              id="purchase-date"
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="purchase-expected-date">
              Estimasi Pengiriman (Opsional)
            </Label>
            <Input
              id="purchase-expected-date"
              type="date"
              value={expectedDate}
              onChange={(e) => setExpectedDate(e.target.value)}
              disabled={submitting}
            />
          </div>
        </div>

        {/* Daftar Produk Pembelian */}
        <div className="space-y-2.5 rounded-xl border border-border/80 bg-secondary/25 p-3">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-semibold text-foreground">
                Daftar Produk Dibeli ({lines.length})
              </h4>
              <p className="text-xs text-muted-foreground">
                Tambahkan beberapa produk, isi kuantitas dan harga beli satuan.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddLine}
              disabled={submitting || products.length === 0}
              className="gap-1.5 text-xs"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Tambah Produk
            </Button>
          </div>

          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {lines.map((line, index) => {
              const qty = Number(line.orderedQuantity);
              const cost = Number(line.unitCost);
              const sub =
                Number.isFinite(qty) &&
                Number.isFinite(cost) &&
                qty > 0 &&
                cost >= 0
                  ? qty * cost
                  : 0;
              const selectedProd = productMap.get(line.productId);

              return (
                <div
                  key={line.key}
                  className="grid gap-2 rounded-lg border bg-card p-2.5 sm:grid-cols-[minmax(0,2fr)_88px_130px_auto]"
                >
                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Produk #{index + 1}
                    </Label>
                    <Select
                      value={line.productId}
                      onChange={(e) =>
                        handleProductChange(line.key, e.target.value)
                      }
                      disabled={submitting}
                    >
                      <option value="">-- Pilih Produk --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.sku}) — Stok: {p.stock} {p.unit}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Qty ({selectedProd?.unit ?? "pcs"})
                    </Label>
                    <Input
                      type="number"
                      min={1}
                      step={1}
                      value={line.orderedQuantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l) =>
                            l.key === line.key
                              ? { ...l, orderedQuantity: e.target.value }
                              : l,
                          ),
                        )
                      }
                      disabled={submitting}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label className="text-[11px] text-muted-foreground">
                      Harga Beli (Rp)
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      value={line.unitCost}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l) =>
                            l.key === line.key
                              ? { ...l, unitCost: e.target.value }
                              : l,
                          ),
                        )
                      }
                      disabled={submitting}
                    />
                  </div>

                  <div className="flex items-end justify-between gap-2 sm:flex-col sm:items-end">
                    <div className="text-right">
                      <p className="text-[10px] text-muted-foreground">
                        Subtotal
                      </p>
                      <p className="text-xs font-semibold tabular-nums">
                        {formatCurrency(sub)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleRemoveLine(line.key)}
                      disabled={submitting || lines.length <= 1}
                      aria-label="Hapus baris produk"
                      className="size-8 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-border/70 pt-2.5">
            <span className="text-xs font-medium text-muted-foreground">
              Total Pembelian (dihitung ulang di backend)
            </span>
            <span className="text-base font-bold text-primary tabular-nums">
              {formatCurrency(computedTotal)}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="purchase-notes">Catatan Pembelian (Opsional)</Label>
          <textarea
            id="purchase-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={submitting}
            placeholder="Contoh: Pengiriman bahan baku pagi, tempo pembayaran 7 hari..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <LoaderCircle
                  className="mr-1.5 size-4 animate-spin"
                  aria-hidden="true"
                />
                Menyimpan...
              </>
            ) : isEdit ? (
              "Simpan Perubahan"
            ) : (
              "Buat Pembelian"
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
