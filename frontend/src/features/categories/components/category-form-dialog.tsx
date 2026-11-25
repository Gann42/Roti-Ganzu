"use client";

import { useState } from "react";
import { LoaderCircle, Save } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { CategoryItem, CategoryPayload } from "@/types/category";

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: CategoryItem | null;
  submitting: boolean;
  error?: string | null;
  onSubmit: (input: CategoryPayload) => Promise<void>;
}

const suggestedCategories = [
  "Bread",
  "Cake",
  "Pastry",
  "Cookies",
  "Donuts",
  "Drinks",
];

export function CategoryFormDialog(props: CategoryFormDialogProps) {
  if (!props.open) return null;

  return (
    <CategoryFormContent key={props.initial?.id ?? "new-category"} {...props} />
  );
}

function CategoryFormContent({
  onOpenChange,
  initial,
  submitting,
  error,
  onSubmit,
}: CategoryFormDialogProps) {
  const isEditing = Boolean(initial);

  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [isActive, setIsActive] = useState(initial ? initial.isActive : true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function clearError(field: string) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    const trimmedName = name.trim();
    const trimmedDesc = description.trim();

    if (trimmedName.length < 2) {
      nextErrors.name = "Nama kategori minimal 2 karakter.";
    } else if (trimmedName.length > 100) {
      nextErrors.name = "Nama kategori maksimal 100 karakter.";
    }

    if (trimmedDesc.length > 500) {
      nextErrors.description = "Deskripsi maksimal 500 karakter.";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    await onSubmit({
      name: trimmedName,
      description: trimmedDesc || null,
      isActive,
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title={
        isEditing
          ? `Edit Kategori · ${initial?.name}`
          : "Tambah Kategori Produk"
      }
      description={
        isEditing
          ? "Perbarui nama, deskripsi, atau status kategori produk GANZU BAKERY."
          : "Buat kategori baru untuk mengelompokkan roti, kue, pastry, dan minuman."
      }
      size="md"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="category-name">
            Nama kategori <span className="text-destructive">*</span>
          </Label>
          <Input
            id="category-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearError("name");
            }}
            placeholder="Contoh: Bread, Cake, Pastry, Cookies, Donuts, Drinks"
            maxLength={100}
            aria-invalid={Boolean(fieldErrors.name)}
            disabled={submitting}
            required
          />
          {fieldErrors.name ? (
            <p className="text-xs text-destructive">{fieldErrors.name}</p>
          ) : !isEditing ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-muted-foreground">Contoh:</span>
              {suggestedCategories.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setName(preset);
                    clearError("name");
                  }}
                  className="rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-secondary"
                >
                  {preset}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="category-description">Deskripsi kategori</Label>
          <Textarea
            id="category-description"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              clearError("description");
            }}
            placeholder="Penjelasan singkat produk dalam kategori ini (opsional)..."
            rows={3}
            maxLength={500}
            aria-invalid={Boolean(fieldErrors.description)}
            disabled={submitting}
          />
          {fieldErrors.description ? (
            <p className="text-xs text-destructive">
              {fieldErrors.description}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="category-status">Status kategori</Label>
          <Select
            id="category-status"
            value={isActive ? "true" : "false"}
            onChange={(e) => setIsActive(e.target.value === "true")}
            disabled={submitting}
          >
            <option value="true">Aktif (tampil di katalog & POS)</option>
            <option value="false">Nonaktif (disembunyikan dari POS)</option>
          </Select>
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
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Save aria-hidden="true" />
            )}
            {submitting
              ? "Menyimpan..."
              : isEditing
                ? "Simpan Perubahan"
                : "Tambah Kategori"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
