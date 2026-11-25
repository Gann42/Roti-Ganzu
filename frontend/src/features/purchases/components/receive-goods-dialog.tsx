"use client";

import { useRef, useState } from "react";
import { LoaderCircle, PackageCheck } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNumber } from "@/lib/format";
import type { PurchaseRecord, ReceivePurchasePayload } from "@/types/purchase";

function todayDateInput(): string {
  const now = new Date();
  const jakarta = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return jakarta.toISOString().slice(0, 10);
}

function generateReceiptKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `grn-${crypto.randomUUID()}`;
  }
  return `grn-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface ReceiveGoodsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  purchase: PurchaseRecord | null;
  submitting: boolean;
  error: string | null;
  onSubmit: (id: string, payload: ReceivePurchasePayload) => Promise<void>;
}

export function ReceiveGoodsDialog({
  open,
  onOpenChange,
  purchase,
  submitting,
  error,
  onSubmit,
}: ReceiveGoodsDialogProps) {
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(generateReceiptKey());

  const [receivedAt, setReceivedAt] = useState(() => todayDateInput());
  const [notes, setNotes] = useState("");
  const [qtyMap, setQtyMap] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    if (purchase) {
      for (const item of purchase.items) {
        initial[item.id] = String(item.remainingQuantity);
      }
    }
    return initial;
  });
  const [localError, setLocalError] = useState<string | null>(null);

  if (!purchase) return null;

  const receivableItems = purchase.items.filter((i) => i.remainingQuantity > 0);

  function fillAllRemaining() {
    if (!purchase) return;
    const next: Record<string, string> = {};
    for (const item of purchase.items) {
      next[item.id] = String(item.remainingQuantity);
    }
    setQtyMap(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!purchase || submitting || submittingRef.current) return;
    setLocalError(null);

    const payloadItems: ReceivePurchasePayload["items"] = [];
    for (const item of receivableItems) {
      const raw = (qtyMap[item.id] ?? "").trim();
      const qty = raw === "" ? 0 : Number(raw);
      if (!Number.isInteger(qty) || qty < 0) {
        setLocalError(
          `Jumlah diterima untuk "${item.productName}" harus bilangan bulat >= 0.`,
        );
        return;
      }
      if (qty > item.remainingQuantity) {
        setLocalError(
          `Jumlah diterima untuk "${item.productName}" (${qty}) melebihi sisa pesanan (${item.remainingQuantity}).`,
        );
        return;
      }
      if (qty > 0) {
        payloadItems.push({
          purchaseItemId: item.id,
          quantityReceived: qty,
        });
      }
    }

    if (payloadItems.length === 0) {
      setLocalError(
        "Masukkan minimal 1 produk dengan jumlah diterima lebih dari 0.",
      );
      return;
    }

    submittingRef.current = true;
    try {
      await onSubmit(purchase.id, {
        idempotencyKey: idempotencyKeyRef.current,
        receivedAt: receivedAt || null,
        notes: notes.trim() || null,
        items: payloadItems,
      });
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={`Penerimaan Barang — ${purchase.purchaseNumber}`}
      description={`Supplier: ${purchase.supplier.name}. Stok bertambah sesuai jumlah yang benar-benar diterima dan otomatis tercatat ke riwayat mutasi stok.`}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {localError || error ? (
          <Alert variant="destructive">
            <AlertDescription>{localError ?? error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          <strong>Catatan Integritas:</strong> Penerimaan barang hanya menambah
          stok (mendukung penerimaan parsial/bertahap) dan{" "}
          <strong>tidak</strong> mengubah status pembayaran menjadi lunas secara
          otomatis.
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="receive-date">Tanggal Penerimaan</Label>
            <Input
              id="receive-date"
              type="date"
              value={receivedAt}
              onChange={(e) => setReceivedAt(e.target.value)}
              disabled={submitting}
            />
          </div>
          <div className="flex items-end justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fillAllRemaining}
              disabled={submitting}
              className="text-xs"
            >
              Isi Semua Sesuai Sisa Pesanan
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="border-b bg-secondary/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left font-medium">Produk</th>
                <th className="px-3 py-2 text-right font-medium">Dipesan</th>
                <th className="px-3 py-2 text-right font-medium">
                  Sudah Diterima
                </th>
                <th className="px-3 py-2 text-right font-medium">Sisa</th>
                <th className="px-3 py-2 text-right font-medium">
                  Terima Sekarang
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {purchase.items.map((item) => {
                const done = item.remainingQuantity <= 0;
                return (
                  <tr key={item.id} className={done ? "bg-muted/30 opacity-70" : ""}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-foreground">
                        {item.productName}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.productSku} · {item.unit}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatNumber(item.orderedQuantity)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-emerald-700">
                      {formatNumber(item.receivedQuantity)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {formatNumber(item.remainingQuantity)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {done ? (
                        <span className="text-xs font-medium text-emerald-700">
                          Lengkap
                        </span>
                      ) : (
                        <Input
                          type="number"
                          min={0}
                          max={item.remainingQuantity}
                          step={1}
                          value={qtyMap[item.id] ?? "0"}
                          onChange={(e) =>
                            setQtyMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          disabled={submitting}
                          className="ml-auto h-8 w-24 text-right tabular-nums"
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="receive-notes">Catatan Penerimaan (Opsional)</Label>
          <textarea
            id="receive-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={submitting}
            placeholder="Contoh: Batch 1 diterima kondisi baik, kemasan utuh..."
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
          <Button
            type="submit"
            disabled={submitting || receivableItems.length === 0}
            className="gap-1.5"
          >
            {submitting ? (
              <>
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Memproses...
              </>
            ) : (
              <>
                <PackageCheck className="size-4" aria-hidden="true" />
                Konfirmasi Penerimaan & Tambah Stok
              </>
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
