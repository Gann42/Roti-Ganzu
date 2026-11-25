"use client";

import { AlertTriangle, LoaderCircle, Trash2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { CategoryItem } from "@/types/category";

interface DeleteCategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: CategoryItem | null;
  submitting: boolean;
  error?: string | null;
  onConfirm: (id: string) => Promise<void>;
}

export function DeleteCategoryDialog({
  open,
  onOpenChange,
  category,
  submitting,
  error,
  onConfirm,
}: DeleteCategoryDialogProps) {
  if (!open || !category) return null;

  const hasProducts = category.productCount > 0;

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title="Hapus Kategori Produk"
      description="Kategori yang masih digunakan oleh produk tidak dapat dihapus permanen."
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
            <p className="font-semibold text-foreground">{category.name}</p>
            <p className="mt-1 text-muted-foreground">
              {hasProducts
                ? `Kategori ini masih terhubung dengan ${category.productCount} produk. Pindahkan produk terlebih dahulu atau nonaktifkan kategori ini.`
                : "Tindakan ini akan menghapus kategori secara permanen dari GANZU BAKERY."}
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
            disabled={submitting || hasProducts}
            onClick={() => onConfirm(category.id)}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 aria-hidden="true" />
            )}
            {submitting ? "Menghapus..." : "Hapus Kategori"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
