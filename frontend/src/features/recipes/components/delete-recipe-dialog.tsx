"use client";

import { AlertTriangle, LoaderCircle, Trash2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { RecipeRecord } from "@/types/recipe";

interface DeleteRecipeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recipe: RecipeRecord | null;
  submitting: boolean;
  error?: string | null;
  onConfirm: (id: string) => Promise<void>;
}

export function DeleteRecipeDialog({
  open,
  onOpenChange,
  recipe,
  submitting,
  error,
  onConfirm,
}: DeleteRecipeDialogProps) {
  if (!open || !recipe) return null;

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title="Hapus Resep Produk"
      description="Resep yang belum pernah digunakan untuk produksi dapat dihapus permanen. Resep yang sudah memiliki riwayat produksi hanya dapat dinonaktifkan."
      size="sm"
    >
      <div className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-3.5 text-sm">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-foreground">{recipe.name}</p>
            <p className="mt-0.5 font-mono text-xs text-muted-foreground">
              {recipe.code} · {recipe.product.name} (v{recipe.version})
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Seluruh daftar komposisi ({recipe.itemsCount} bahan baku) pada
              resep ini akan ikut dihapus.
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
            onClick={() => void onConfirm(recipe.id)}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 aria-hidden="true" />
            )}
            {submitting ? "Menghapus..." : "Hapus Resep"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
