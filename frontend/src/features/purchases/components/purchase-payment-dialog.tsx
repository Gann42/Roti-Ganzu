"use client";

import { useRef, useState } from "react";
import { LoaderCircle, Wallet } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatCurrency } from "@/lib/format";
import type {
  PurchaseRecord,
  RecordPurchasePaymentPayload,
} from "@/types/purchase";
import type { PaymentMethod } from "@/types/sale";

import { PurchasePaymentStatusBadge } from "./purchase-badges";

function todayDateInput(): string {
  const now = new Date();
  const jakarta = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return jakarta.toISOString().slice(0, 10);
}

function generatePaymentKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `ppy-${crypto.randomUUID()}`;
  }
  return `ppy-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

interface PurchasePaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  purchase: PurchaseRecord | null;
  submitting: boolean;
  error: string | null;
  onSubmit: (id: string, payload: RecordPurchasePaymentPayload) => Promise<void>;
}

export function PurchasePaymentDialog({
  open,
  onOpenChange,
  purchase,
  submitting,
  error,
  onSubmit,
}: PurchasePaymentDialogProps) {
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(generatePaymentKey());

  const [amount, setAmount] = useState(() =>
    purchase ? String(purchase.remainingAmount) : "",
  );
  const [method, setMethod] = useState<PaymentMethod>("TRANSFER");
  const [paidAt, setPaidAt] = useState(() => todayDateInput());
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  if (!purchase) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!purchase || submitting || submittingRef.current) return;
    setLocalError(null);

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setLocalError("Nominal pembayaran harus lebih dari 0.");
      return;
    }
    if (parsedAmount > purchase.remainingAmount) {
      setLocalError(
        `Nominal pembayaran (${formatCurrency(parsedAmount)}) melebihi sisa tagihan (${formatCurrency(purchase.remainingAmount)}).`,
      );
      return;
    }

    submittingRef.current = true;
    try {
      await onSubmit(purchase.id, {
        idempotencyKey: idempotencyKeyRef.current,
        amount: parsedAmount,
        method,
        paidAt: paidAt || null,
        referenceNumber: referenceNumber.trim() || null,
        notes: notes.trim() || null,
      });
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size="md"
      title={`Catat Pembayaran — ${purchase.purchaseNumber}`}
      description={`Pencatatan pembayaran manual ke supplier ${purchase.supplier.name}.`}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {localError || error ? (
          <Alert variant="destructive">
            <AlertDescription>{localError ?? error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="grid grid-cols-3 gap-2 rounded-xl border bg-secondary/30 p-3 text-xs">
          <div>
            <p className="text-muted-foreground">Total Tagihan</p>
            <p className="mt-0.5 font-semibold tabular-nums">
              {formatCurrency(purchase.totalAmount)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Sudah Dibayar</p>
            <p className="mt-0.5 font-semibold text-emerald-700 tabular-nums">
              {formatCurrency(purchase.paidAmount)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Sisa Tagihan</p>
            <p className="mt-0.5 font-bold text-primary tabular-nums">
              {formatCurrency(purchase.remainingAmount)}
            </p>
          </div>
          <div className="col-span-3 flex items-center justify-between border-t border-border/60 pt-2">
            <span className="text-muted-foreground">Status Saat Ini</span>
            <PurchasePaymentStatusBadge status={purchase.paymentStatus} />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="pay-amount">Jumlah Dibayar (Rp) *</Label>
              <button
                type="button"
                onClick={() => setAmount(String(purchase.remainingAmount))}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Bayar Lunas
              </button>
            </div>
            <Input
              id="pay-amount"
              type="number"
              min={1}
              max={purchase.remainingAmount}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay-method">Metode Pembayaran *</Label>
            <Select
              id="pay-method"
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              disabled={submitting}
            >
              <option value="TRANSFER">Transfer Bank</option>
              <option value="CASH">Tunai (Cash)</option>
              <option value="QRIS">QRIS</option>
              <option value="DEBIT">Kartu Debit</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay-date">Tanggal Pembayaran</Label>
            <Input
              id="pay-date"
              type="date"
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay-ref">Nomor Referensi / Bukti (Opsional)</Label>
            <Input
              id="pay-ref"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              disabled={submitting}
              placeholder="Contoh: TRF-BCA-20261118"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pay-notes">Catatan Pembayaran (Opsional)</Label>
          <textarea
            id="pay-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={submitting}
            placeholder="Contoh: DP 50% / Pelunasan faktur supplier..."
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
            disabled={submitting || purchase.remainingAmount <= 0}
            className="gap-1.5"
          >
            {submitting ? (
              <>
                <LoaderCircle
                  className="size-4 animate-spin"
                  aria-hidden="true"
                />
                Menyimpan...
              </>
            ) : (
              <>
                <Wallet className="size-4" aria-hidden="true" />
                Simpan Pembayaran
              </>
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
