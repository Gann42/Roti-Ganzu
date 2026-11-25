"use client";

import { AlertTriangle, LoaderCircle, Trash2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { ProductItem } from "@/types/product";

interface DeleteProductDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: ProductItem | null;
  submitting: boolean;
  error?: string | null;
  onConfirm: (id: string) => Promise<void>;
}

export function DeleteProductDialog({
  open,
  onOpenChange,
  product,
  submitting,
  error,
  onConfirm,
}: DeleteProductDialogProps) {
  if (!open || !product) return null;

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title="Hapus Produk"
      description="Produk yang sudah memiliki riwayat transaksi tidak dapat dihapus permanen."
      size="sm"
    >
      <div className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-3.5 text-xs leading-5">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-foreground">{product.name}</p>
            <p className="font-mono text-[11px] text-muted-foreground">
              SKU: {product.sku}
            </p>
            <p className="mt-1.5 text-muted-foreground">
              Apakah Anda yakin ingin menghapus produk ini dari katalog GANZU
              BAKERY? Jika sudah pernah terjual, ubah statusnya menjadi Tidak
              Tersedia.
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={submitting}
            onClick={() => onConfirm(product.id)}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 aria-hidden="true" />
            )}
            {submitting ? "Menghapus..." : "Hapus Produk"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
