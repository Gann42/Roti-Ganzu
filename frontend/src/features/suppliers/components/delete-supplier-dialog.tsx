"use client";

import { AlertTriangle, LoaderCircle, Trash2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { SupplierItem } from "@/types/supplier";

interface DeleteSupplierDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplier: SupplierItem | null;
  submitting: boolean;
  error?: string | null;
  onConfirm: (id: string) => Promise<void>;
}

export function DeleteSupplierDialog({
  open,
  onOpenChange,
  supplier,
  submitting,
  error,
  onConfirm,
}: DeleteSupplierDialogProps) {
  if (!open || !supplier) return null;

  const isLinked =
    supplier.productCount > 0 || supplier.stockMovementCount > 0;

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title="Hapus Supplier"
      description="Supplier yang masih terhubung dengan produk atau riwayat stok tidak dapat dihapus permanen."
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
            <p className="font-semibold text-foreground">{supplier.name}</p>
            <p className="mt-1 text-muted-foreground">
              {isLinked
                ? `Supplier ini terhubung dengan ${supplier.productCount} produk dan ${supplier.stockMovementCount} mutasi stok. Nonaktifkan supplier ini sebagai gantinya.`
                : "Tindakan ini akan menghapus data supplier secara permanen."}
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
            disabled={submitting || isLinked}
            onClick={() => onConfirm(supplier.id)}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 aria-hidden="true" />
            )}
            {submitting ? "Menghapus..." : "Hapus Supplier"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
