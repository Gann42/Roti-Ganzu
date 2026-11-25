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
import type { SupplierItem, SupplierPayload } from "@/types/supplier";

interface SupplierFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: SupplierItem | null;
  submitting: boolean;
  error?: string | null;
  onSubmit: (input: SupplierPayload) => Promise<void>;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[0-9+\-\s()]+$/;

export function SupplierFormDialog(props: SupplierFormDialogProps) {
  if (!props.open) return null;

  return (
    <SupplierFormContent key={props.initial?.id ?? "new-supplier"} {...props} />
  );
}

function SupplierFormContent({
  onOpenChange,
  initial,
  submitting,
  error,
  onSubmit,
}: SupplierFormDialogProps) {
  const isEditing = Boolean(initial);

  const [name, setName] = useState(initial?.name ?? "");
  const [contactPerson, setContactPerson] = useState(
    initial?.contactPerson ?? "",
  );
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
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
    const trimmedContact = contactPerson.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedAddress = address.trim();
    const trimmedNotes = notes.trim();

    if (trimmedName.length < 2) {
      nextErrors.name = "Nama supplier minimal 2 karakter.";
    } else if (trimmedName.length > 150) {
      nextErrors.name = "Nama supplier maksimal 150 karakter.";
    }

    if (trimmedPhone.length < 6) {
      nextErrors.phone = "Nomor telepon minimal 6 karakter.";
    } else if (!phonePattern.test(trimmedPhone)) {
      nextErrors.phone =
        "Nomor telepon hanya boleh berisi angka, spasi, +, -, atau tanda kurung.";
    }

    if (trimmedEmail && !emailPattern.test(trimmedEmail)) {
      nextErrors.email = "Format email tidak valid.";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    await onSubmit({
      name: trimmedName,
      contactPerson: trimmedContact || null,
      phone: trimmedPhone,
      email: trimmedEmail || null,
      address: trimmedAddress || null,
      notes: trimmedNotes || null,
      isActive,
    });
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title={isEditing ? `Edit Supplier · ${initial?.name}` : "Tambah Supplier"}
      description={
        isEditing
          ? "Perbarui informasi kontak, alamat, atau catatan pemasok bahan baku."
          : "Catat data pemasok tepung, butter, cokelat, kemasan, atau bahan bakery lainnya."
      }
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="supplier-name">
              Nama supplier <span className="text-destructive">*</span>
            </Label>
            <Input
              id="supplier-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearError("name");
              }}
              placeholder="Contoh: PT Tepung Nusantara"
              maxLength={150}
              aria-invalid={Boolean(fieldErrors.name)}
              disabled={submitting}
              required
            />
            {fieldErrors.name ? (
              <p className="text-xs text-destructive">{fieldErrors.name}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="supplier-contact">Nama kontak (PIC)</Label>
            <Input
              id="supplier-contact"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
              placeholder="Contoh: Hendra Wijaya"
              maxLength={100}
              disabled={submitting}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="supplier-phone">
              Nomor telepon <span className="text-destructive">*</span>
            </Label>
            <Input
              id="supplier-phone"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                clearError("phone");
              }}
              placeholder="Contoh: 081210001001"
              maxLength={30}
              aria-invalid={Boolean(fieldErrors.phone)}
              disabled={submitting}
              required
            />
            {fieldErrors.phone ? (
              <p className="text-xs text-destructive">{fieldErrors.phone}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="supplier-email">Email (opsional)</Label>
            <Input
              id="supplier-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearError("email");
              }}
              placeholder="order@supplier.co.id"
              maxLength={255}
              aria-invalid={Boolean(fieldErrors.email)}
              disabled={submitting}
            />
            {fieldErrors.email ? (
              <p className="text-xs text-destructive">{fieldErrors.email}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="supplier-status">Status supplier</Label>
            <Select
              id="supplier-status"
              value={isActive ? "true" : "false"}
              onChange={(e) => setIsActive(e.target.value === "true")}
              disabled={submitting}
            >
              <option value="true">Aktif</option>
              <option value="false">Nonaktif</option>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="supplier-address">Alamat</Label>
          <Textarea
            id="supplier-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Alamat gudang atau kantor pemasok..."
            rows={2}
            maxLength={500}
            disabled={submitting}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="supplier-notes">Catatan</Label>
          <Textarea
            id="supplier-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Jadwal kirim, jenis bahan baku, atau termin pembayaran..."
            rows={2}
            maxLength={1000}
            disabled={submitting}
          />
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
                : "Tambah Supplier"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
