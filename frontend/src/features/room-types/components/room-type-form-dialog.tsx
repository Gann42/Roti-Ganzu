"use client";

import { useState } from "react";
import { LoaderCircle, Plus, Save, X } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { RoomTypeInput, RoomTypeWithCount } from "@/types/room";

interface RoomTypeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: RoomTypeWithCount | null;
  submitting: boolean;
  error?: string | null;
  onSubmit: (input: RoomTypeInput) => Promise<void>;
}

interface FormValues {
  name: string;
  description: string;
  capacity: string;
  size: string;
  price: string;
  image: string;
}

const emptyValues: FormValues = {
  name: "",
  description: "",
  capacity: "2",
  size: "24",
  price: "",
  image: "",
};

export function RoomTypeFormDialog(props: RoomTypeFormDialogProps) {
  if (!props.open) {
    return null;
  }

  // Key memaksa form dibuat ulang setiap tipe yang diedit berubah, sehingga
  // nilai awal selalu segar tanpa setState di dalam effect.
  return (
    <RoomTypeFormContent
      key={props.initial?.id ?? "new"}
      {...props}
    />
  );
}

function RoomTypeFormContent({
  onOpenChange,
  initial,
  submitting,
  error,
  onSubmit,
}: RoomTypeFormDialogProps) {
  const [values, setValues] = useState<FormValues>(() =>
    initial
      ? {
          name: initial.name,
          description: initial.description ?? "",
          capacity: String(initial.capacity),
          size: String(initial.size),
          price: String(Number(initial.price)),
          image: initial.image ?? "",
        }
      : emptyValues,
  );
  const [facilities, setFacilities] = useState<string[]>(
    initial?.facilities ?? [],
  );
  const [facilityInput, setFacilityInput] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function updateValue<K extends keyof FormValues>(
    key: K,
    value: FormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function addFacility() {
    const facility = facilityInput.trim();

    if (!facility) return;

    if (!facilities.some((item) => item.toLowerCase() === facility.toLowerCase())) {
      setFacilities((current) => [...current, facility].slice(0, 30));
    }

    setFacilityInput("");
    setFieldErrors((current) => {
      if (!current.facilities) return current;
      const next = { ...current };
      delete next.facilities;
      return next;
    });
  }

  function removeFacility(facility: string) {
    setFacilities((current) => current.filter((item) => item !== facility));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    const price = Number(values.price);
    const capacity = Number(values.capacity);
    const size = Number(values.size);

    if (values.name.trim().length < 2) {
      nextErrors.name = "Nama tipe kamar minimal 2 karakter.";
    } else if (values.name.trim().length > 80) {
      nextErrors.name = "Nama tipe kamar terlalu panjang.";
    }

    if (
      !values.price.trim() ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      nextErrors.price = "Harga wajib diisi dan harus lebih dari 0.";
    } else if (price > 1_000_000_000) {
      nextErrors.price = "Harga terlalu besar.";
    }

    if (
      !values.capacity.trim() ||
      !Number.isInteger(capacity) ||
      capacity < 1
    ) {
      nextErrors.capacity = "Kapasitas minimal 1 orang.";
    } else if (capacity > 20) {
      nextErrors.capacity = "Kapasitas maksimal 20 orang.";
    }

    if (!values.size.trim() || !Number.isInteger(size) || size < 1) {
      nextErrors.size = "Luas kamar minimal 1 m².";
    } else if (size > 1_000) {
      nextErrors.size = "Luas kamar terlalu besar.";
    }

    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    await onSubmit({
      name: values.name.trim(),
      description: values.description.trim() || null,
      capacity,
      size,
      facilities,
      price,
      image: values.image.trim() || null,
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title={initial ? `Edit tipe ${initial.name}` : "Tambah tipe kamar"}
      description="Perubahan harga dan fasilitas tipe kamar berlaku untuk kamar yang memakai tipe ini."
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="type-name">
            Nama tipe <span className="text-destructive">*</span>
          </Label>
          <Input
            id="type-name"
            value={values.name}
            onChange={(event) => updateValue("name", event.target.value)}
            placeholder="Contoh: Superior"
            maxLength={80}
            aria-invalid={Boolean(fieldErrors.name)}
            disabled={submitting}
            required
          />
          {fieldErrors.name ? (
            <p className="text-xs text-destructive">{fieldErrors.name}</p>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="type-price">
              Harga / malam <span className="text-destructive">*</span>
            </Label>
            <Input
              id="type-price"
              type="number"
              inputMode="numeric"
              min={1}
              step={1000}
              value={values.price}
              onChange={(event) => updateValue("price", event.target.value)}
              placeholder="350000"
              aria-invalid={Boolean(fieldErrors.price)}
              disabled={submitting}
              required
            />
            {fieldErrors.price ? (
              <p className="text-xs text-destructive">{fieldErrors.price}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="type-capacity">
              Kapasitas <span className="text-destructive">*</span>
            </Label>
            <Input
              id="type-capacity"
              type="number"
              inputMode="numeric"
              min={1}
              max={20}
              value={values.capacity}
              onChange={(event) => updateValue("capacity", event.target.value)}
              aria-invalid={Boolean(fieldErrors.capacity)}
              disabled={submitting}
              required
            />
            {fieldErrors.capacity ? (
              <p className="text-xs text-destructive">{fieldErrors.capacity}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="type-size">
              Luas (m²) <span className="text-destructive">*</span>
            </Label>
            <Input
              id="type-size"
              type="number"
              inputMode="numeric"
              min={1}
              max={1000}
              value={values.size}
              onChange={(event) => updateValue("size", event.target.value)}
              aria-invalid={Boolean(fieldErrors.size)}
              disabled={submitting}
              required
            />
            {fieldErrors.size ? (
              <p className="text-xs text-destructive">{fieldErrors.size}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="facility-input">Fasilitas</Label>
          <div className="flex gap-2">
            <Input
              id="facility-input"
              value={facilityInput}
              onChange={(event) => setFacilityInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addFacility();
                }
              }}
              placeholder="Contoh: AC, WiFi, TV"
              maxLength={80}
              disabled={submitting}
            />
            <Button
              type="button"
              variant="outline"
              onClick={addFacility}
              disabled={submitting || !facilityInput.trim()}
            >
              <Plus aria-hidden="true" />
              Tambah
            </Button>
          </div>
          {facilities.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {facilities.map((facility) => (
                <span
                  key={facility}
                  className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2.5 py-1 text-xs"
                >
                  {facility}
                  <button
                    type="button"
                    onClick={() => removeFacility(facility)}
                    disabled={submitting}
                    className="rounded-full text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                    aria-label={`Hapus fasilitas ${facility}`}
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Tambahkan fasilitas satu per satu. Maksimal 30 fasilitas.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="type-description">Deskripsi</Label>
          <Textarea
            id="type-description"
            value={values.description}
            onChange={(event) => updateValue("description", event.target.value)}
            placeholder="Deskripsi singkat tipe kamar."
            maxLength={2_000}
            disabled={submitting}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="type-image">URL gambar (opsional)</Label>
          <Input
            id="type-image"
            type="url"
            value={values.image}
            onChange={(event) => updateValue("image", event.target.value)}
            placeholder="https://contoh.com/gambar-kamar.jpg"
            maxLength={2_048}
            disabled={submitting}
          />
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
            {submitting
              ? "Menyimpan..."
              : initial
                ? "Simpan Perubahan"
                : "Simpan Tipe Kamar"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
