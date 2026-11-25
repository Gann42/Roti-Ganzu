"use client";

import { useState } from "react";
import { LoaderCircle, Save } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { GuestInput, GuestWithCount } from "@/types/guest";

interface GuestFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: GuestWithCount | null;
  submitting: boolean;
  error?: string | null;
  onSubmit: (input: GuestInput) => Promise<void>;
}

interface FormValues {
  fullName: string;
  email: string;
  phone: string;
  identityNumber: string;
  address: string;
}

const emptyValues: FormValues = {
  fullName: "",
  email: "",
  phone: "",
  identityNumber: "",
  address: "",
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function GuestFormDialog(props: GuestFormDialogProps) {
  if (!props.open) {
    return null;
  }

  // Key memaksa form dibuat ulang setiap tamu yang diedit berubah, sehingga
  // nilai awal selalu segar tanpa setState di dalam effect.
  return <GuestFormContent key={props.initial?.id ?? "new"} {...props} />;
}

function GuestFormContent({
  onOpenChange,
  initial,
  submitting,
  error,
  onSubmit,
}: GuestFormDialogProps) {
  const [values, setValues] = useState<FormValues>(() =>
    initial
      ? {
          fullName: initial.fullName,
          email: initial.email ?? "",
          phone: initial.phone,
          identityNumber: initial.identityNumber ?? "",
          address: initial.address ?? "",
        }
      : emptyValues,
  );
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

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    const fullName = values.fullName.trim();
    const email = values.email.trim();
    const phone = values.phone.replace(/[\s().-]/g, "");
    const identityNumber = values.identityNumber.trim();
    const address = values.address.trim();

    if (fullName.length < 2) {
      nextErrors.fullName = "Nama tamu minimal 2 karakter.";
    } else if (fullName.length > 120) {
      nextErrors.fullName = "Nama tamu terlalu panjang.";
    }

    if (email && email.length > 255) {
      nextErrors.email = "Email terlalu panjang.";
    } else if (email && !emailPattern.test(email)) {
      nextErrors.email = "Format email tidak valid.";
    }

    if (!phone) {
      nextErrors.phone = "Nomor telepon wajib diisi.";
    } else if (!/^\+?[0-9]{8,15}$/.test(phone)) {
      nextErrors.phone =
        "Format nomor telepon tidak valid. Gunakan 8-15 digit, boleh diawali +.";
    }

    if (identityNumber && identityNumber.length < 3) {
      nextErrors.identityNumber = "Nomor identitas minimal 3 karakter.";
    } else if (identityNumber.length > 50) {
      nextErrors.identityNumber = "Nomor identitas terlalu panjang.";
    }

    if (address.length > 2_000) {
      nextErrors.address = "Alamat terlalu panjang.";
    }

    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    await onSubmit({
      fullName,
      email: email ? email.toLowerCase() : null,
      phone,
      identityNumber: identityNumber || null,
      address: address || null,
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title={initial ? `Edit tamu ${initial.fullName}` : "Tambah tamu"}
      description={
        initial
          ? "Perbarui data identitas dan kontak tamu. Nomor identitas tidak boleh dipakai tamu lain."
          : "Simpan data identitas dan kontak tamu untuk kebutuhan reservasi."
      }
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="guest-full-name">
            Nama lengkap <span className="text-destructive">*</span>
          </Label>
          <Input
            id="guest-full-name"
            value={values.fullName}
            onChange={(event) => updateValue("fullName", event.target.value)}
            placeholder="Contoh: Budi Santoso"
            maxLength={120}
            autoComplete="name"
            aria-invalid={Boolean(fieldErrors.fullName)}
            disabled={submitting}
            required
          />
          {fieldErrors.fullName ? (
            <p className="text-xs text-destructive">{fieldErrors.fullName}</p>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="guest-email">Email (opsional)</Label>
            <Input
              id="guest-email"
              type="email"
              value={values.email}
              onChange={(event) => updateValue("email", event.target.value)}
              placeholder="tamu@contoh.com"
              maxLength={255}
              autoComplete="email"
              aria-invalid={Boolean(fieldErrors.email)}
              disabled={submitting}
            />
            {fieldErrors.email ? (
              <p className="text-xs text-destructive">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="guest-phone">
              Nomor telepon <span className="text-destructive">*</span>
            </Label>
            <Input
              id="guest-phone"
              type="tel"
              value={values.phone}
              onChange={(event) => updateValue("phone", event.target.value)}
              placeholder="+62 812-3456-7890"
              maxLength={30}
              autoComplete="tel"
              aria-invalid={Boolean(fieldErrors.phone)}
              disabled={submitting}
              required
            />
            {fieldErrors.phone ? (
              <p className="text-xs text-destructive">{fieldErrors.phone}</p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Spasi, tanda hubung, titik, dan tanda kurung akan dinormalisasi.
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="guest-identity">Nomor identitas (opsional)</Label>
          <Input
            id="guest-identity"
            value={values.identityNumber}
            onChange={(event) =>
              updateValue("identityNumber", event.target.value)
            }
            placeholder="Contoh: 3273012345670001"
            maxLength={50}
            aria-invalid={Boolean(fieldErrors.identityNumber)}
            disabled={submitting}
          />
          {fieldErrors.identityNumber ? (
            <p className="text-xs text-destructive">
              {fieldErrors.identityNumber}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              KTP, paspor, atau identitas lain. Harus unik untuk setiap tamu.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="guest-address">Alamat (opsional)</Label>
          <Textarea
            id="guest-address"
            value={values.address}
            onChange={(event) => updateValue("address", event.target.value)}
            placeholder="Alamat lengkap tamu."
            maxLength={2_000}
            autoComplete="street-address"
            aria-invalid={Boolean(fieldErrors.address)}
            disabled={submitting}
          />
          {fieldErrors.address ? (
            <p className="text-xs text-destructive">{fieldErrors.address}</p>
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
            {submitting
              ? "Menyimpan..."
              : initial
                ? "Simpan Perubahan"
                : "Simpan Tamu"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
