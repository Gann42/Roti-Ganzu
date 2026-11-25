"use client";

import { useState } from "react";
import { LoaderCircle, Save } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatNumber } from "@/lib/format";
import type { InventoryProductItem } from "@/types/inventory";

interface MinStockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: InventoryProductItem | null;
  submitting: boolean;
  error?: string | null;
  onSubmit: (productId: string, minStock: number) => Promise<void>;
}

export function MinStockDialog(props: MinStockDialogProps) {
  if (!props.open || !props.product) return null;

  return <MinStockFormContent key={props.product.id} {...props} />;
}

function MinStockFormContent({
  onOpenChange,
  product,
  submitting,
  error,
  onSubmit,
}: MinStockDialogProps) {
  const [minStock, setMinStock] = useState(
    product ? String(product.minStock) : "5",
  );
  const [fieldError, setFieldError] = useState<string | null>(null);

  if (!product) return null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product) return;

    const parsed = Number(minStock);
    if (!Number.isInteger(parsed) || parsed < 0) {
      setFieldError("Batas minimum stok harus berupa bilangan bulat minimal 0.");
      return;
    }

    setFieldError(null);
    await onSubmit(product.id, parsed);
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title="Atur Batas Minimum Stok"
      description="Peringatan stok menipis akan aktif saat stok produk sama dengan atau di bawah batas ini."
      size="sm"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="rounded-xl border bg-secondary/40 p-3 text-xs">
          <p className="font-semibold text-foreground">{product.name}</p>
          <p className="mt-0.5 text-muted-foreground">
            SKU: <span className="font-mono">{product.sku}</span> · Stok saat
            ini:{" "}
            <strong className="text-foreground">
              {formatNumber(product.stock)} {product.unit}
            </strong>
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="min-stock-input">
            Batas minimum stok ({product.unit}){" "}
            <span className="text-destructive">*</span>
          </Label>
          <Input
            id="min-stock-input"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={minStock}
            onChange={(e) => {
              setMinStock(e.target.value);
              setFieldError(null);
            }}
            aria-invalid={Boolean(fieldError)}
            disabled={submitting}
            required
          />
          {fieldError ? (
            <p className="text-xs text-destructive">{fieldError}</p>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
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
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Save aria-hidden="true" />
            )}
            {submitting ? "Menyimpan..." : "Simpan Batas"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
