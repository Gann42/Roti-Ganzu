"use client";

import { useState } from "react";
import { Percent, Tag, Trash2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCurrency } from "@/lib/format";
import { formatTaxRate } from "@/lib/ppn";
import { calculateDiscountAmount, type DiscountType } from "@/lib/pricing";

export interface DiscountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle: string;
  baseAmount: number;
  initialType: DiscountType;
  initialValue: number;
  isAdmin: boolean;
  cashierMaxPercent: number;
  cashierMaxAmount: number;
  /**
   * Batas sisa nominal diskon untuk Kasir setelah memperhitungkan diskon lain
   * pada transaksi (mencegah kombinasi diskon item + global melebihi batas transaksi).
   */
  cashierMaxRemainingAmount?: number;
  /**
   * Batas persentase efektif untuk seluruh transaksi jika ada diskon lain.
   */
  cashierMaxTotalRemainingAmount?: number;
  onApply: (type: DiscountType, value: number) => void;
}

export function DiscountDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  baseAmount,
  initialType,
  initialValue,
  isAdmin,
  cashierMaxPercent,
  cashierMaxAmount,
  cashierMaxRemainingAmount,
  cashierMaxTotalRemainingAmount,
  onApply,
}: DiscountDialogProps) {
  if (!open) return null;

  return (
    <DiscountDialogContent
      onOpenChange={onOpenChange}
      title={title}
      subtitle={subtitle}
      baseAmount={baseAmount}
      initialType={initialType}
      initialValue={initialValue}
      isAdmin={isAdmin}
      cashierMaxPercent={cashierMaxPercent}
      cashierMaxAmount={cashierMaxAmount}
      cashierMaxRemainingAmount={cashierMaxRemainingAmount}
      cashierMaxTotalRemainingAmount={cashierMaxTotalRemainingAmount}
      onApply={onApply}
    />
  );
}

function DiscountDialogContent({
  onOpenChange,
  title,
  subtitle,
  baseAmount,
  initialType,
  initialValue,
  isAdmin,
  cashierMaxPercent,
  cashierMaxAmount,
  cashierMaxRemainingAmount,
  cashierMaxTotalRemainingAmount,
  onApply,
}: Omit<DiscountDialogProps, "open">) {
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED">(
    initialType === "FIXED" ? "FIXED" : "PERCENTAGE",
  );
  const [valueInput, setValueInput] = useState<string>(
    initialType !== "NONE" && initialValue > 0 ? String(initialValue) : "",
  );
  const [error, setError] = useState<string | null>(null);

  const parsedValue = Number(valueInput);
  const hasValidNum =
    valueInput.trim() !== "" && Number.isFinite(parsedValue) && parsedValue >= 0;

  const preview = calculateDiscountAmount({
    baseAmount,
    discountType: hasValidNum ? discountType : "NONE",
    discountValue: hasValidNum ? parsedValue : 0,
  });

  function validateAndApply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (valueInput.trim() === "" || !Number.isFinite(parsedValue) || parsedValue < 0) {
      setError("Masukkan nilai diskon yang valid (minimal 0).");
      return;
    }

    if (parsedValue === 0) {
      onApply("NONE", 0);
      onOpenChange(false);
      return;
    }

    if (discountType === "PERCENTAGE" && parsedValue > 100) {
      setError("Diskon persentase maksimal 100%.");
      return;
    }

    if (discountType === "FIXED" && parsedValue > baseAmount) {
      setError(
        `Diskon nominal tidak boleh melebihi nilai dasar (${formatCurrency(baseAmount)}).`,
      );
      return;
    }

    const computed = calculateDiscountAmount({
      baseAmount,
      discountType,
      discountValue: parsedValue,
    });

    if (!isAdmin) {
      if (discountType === "PERCENTAGE" && parsedValue > cashierMaxPercent) {
        setError(
          `Batas diskon Kasir maksimal ${formatTaxRate(cashierMaxPercent)}%. Hubungi Admin untuk diskon lebih besar.`,
        );
        return;
      }

      const maxByPct = Math.round(
        (baseAmount * Math.round(cashierMaxPercent * 100)) / 10000,
      );
      if (computed.discountAmount > maxByPct) {
        setError(
          `Nominal diskon melebihi batas Kasir (${formatTaxRate(cashierMaxPercent)}% = maksimal ${formatCurrency(maxByPct)}).`,
        );
        return;
      }

      const effectiveMaxAmt = Math.min(
        cashierMaxAmount,
        cashierMaxRemainingAmount ?? cashierMaxAmount,
        cashierMaxTotalRemainingAmount ?? cashierMaxAmount,
      );
      if (computed.discountAmount > effectiveMaxAmt) {
        setError(
          `Diskon melebihi sisa batas transaksi Kasir (maksimal ${formatCurrency(Math.max(0, effectiveMaxAmt))}).`,
        );
        return;
      }
    }

    onApply(computed.discountType, computed.discountValue);
    onOpenChange(false);
  }

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={title}
      description={subtitle}
      size="sm"
    >
      <form onSubmit={validateAndApply} noValidate className="space-y-4">
        {!isAdmin ? (
          <Alert>
            <AlertDescription className="text-xs">
              Batas diskon Kasir: maksimal{" "}
              <strong>{formatTaxRate(cashierMaxPercent)}%</strong> dan maksimal{" "}
              <strong>{formatCurrency(cashierMaxAmount)}</strong> per transaksi.
            </AlertDescription>
          </Alert>
        ) : null}

        {/* Pilih Jenis Diskon */}
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Jenis Diskon</Label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setDiscountType("PERCENTAGE");
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                discountType === "PERCENTAGE"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-secondary/60"
              }`}
            >
              <Percent className="size-3.5" aria-hidden="true" />
              Persentase (%)
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscountType("FIXED");
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                discountType === "FIXED"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-secondary/60"
              }`}
            >
              <Tag className="size-3.5" aria-hidden="true" />
              Nominal (Rp)
            </button>
          </div>
        </div>

        {/* Input Nilai Diskon */}
        <div className="space-y-1.5">
          <Label htmlFor="discount-dialog-value">
            {discountType === "PERCENTAGE"
              ? "Persentase Diskon (%)"
              : "Nominal Diskon (Rp)"}
          </Label>
          <div className="relative">
            <Input
              id="discount-dialog-value"
              type="number"
              inputMode={discountType === "PERCENTAGE" ? "decimal" : "numeric"}
              min={0}
              max={discountType === "PERCENTAGE" ? 100 : baseAmount}
              step={discountType === "PERCENTAGE" ? "0.01" : "100"}
              value={valueInput}
              onChange={(e) => {
                setValueInput(e.target.value);
                setError(null);
              }}
              placeholder={
                discountType === "PERCENTAGE" ? "Contoh: 10" : "Contoh: 5000"
              }
              autoFocus
              className="pr-10 tabular-nums"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
              {discountType === "PERCENTAGE" ? "%" : "Rp"}
            </span>
          </div>
        </div>

        {/* Preview Perhitungan */}
        <div className="space-y-1 rounded-lg border border-border bg-muted/30 p-3 text-xs tabular-nums">
          <div className="flex justify-between text-muted-foreground">
            <span>Nilai Dasar</span>
            <span>{formatCurrency(baseAmount)}</span>
          </div>
          <div className="flex justify-between text-success">
            <span>Potongan Diskon</span>
            <span>-{formatCurrency(preview.discountAmount)}</span>
          </div>
          <div className="flex justify-between border-t border-border/70 pt-1.5 font-bold text-foreground">
            <span>Setelah Diskon</span>
            <span>{formatCurrency(preview.netAmount)}</span>
          </div>
        </div>

        {error ? (
          <Alert variant="destructive" className="py-2">
            <AlertDescription className="text-xs">{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-between">
          {initialType !== "NONE" && initialValue > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                onApply("NONE", 0);
                onOpenChange(false);
              }}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              Hapus Diskon
            </Button>
          ) : (
            <span />
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit">Terapkan Diskon</Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
