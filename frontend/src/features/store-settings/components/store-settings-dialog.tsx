"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, Save } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/api-error";
import type { StoreSettingItem } from "@/types/store-setting";

import {
  getStoreSetting,
  updateStoreSetting,
} from "../api/store-settings-api";

interface StoreSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: (updated: StoreSettingItem) => void;
}

const phonePattern = /^[0-9+\-\s()]{6,30}$/;

export function StoreSettingsDialog({
  open,
  onOpenChange,
  onSaved,
}: StoreSettingsDialogProps) {
  if (!open) return null;

  return (
    <StoreSettingsDialogContent
      onOpenChange={onOpenChange}
      onSaved={onSaved}
    />
  );
}

function StoreSettingsDialogContent({
  onOpenChange,
  onSaved,
}: Omit<StoreSettingsDialogProps, "open">) {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [storeName, setStoreName] = useState("GANZU BAKERY");
  const [tagline, setTagline] = useState("Freshly Baked Everyday");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [receiptFooter, setReceiptFooter] = useState(
    "Terima kasih telah berbelanja di GANZU BAKERY!",
  );

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const data = await getStoreSetting();
        if (!active) return;
        setStoreName(data.storeName || "GANZU BAKERY");
        setTagline(data.tagline ?? "");
        setAddress(data.address ?? "");
        setPhone(data.phone ?? "");
        setReceiptFooter(data.receiptFooter ?? "");
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          getApiErrorMessage(err, "Gagal memuat konfigurasi identitas toko."),
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    const trimmedName = storeName.trim();
    const trimmedPhone = phone.trim();

    if (trimmedName.length < 2) {
      nextErrors.storeName = "Nama toko minimal 2 karakter.";
    }

    if (trimmedPhone && !phonePattern.test(trimmedPhone)) {
      nextErrors.phone =
        "Nomor telepon hanya boleh 6–30 karakter (angka, spasi, +, -, atau tanda kurung).";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setError(null);
    try {
      const updated = await updateStoreSetting({
        storeName: trimmedName,
        tagline: tagline.trim() || null,
        address: address.trim() || null,
        phone: trimmedPhone || null,
        receiptHeader: trimmedName,
        receiptFooter: receiptFooter.trim() || null,
      });

      toast({
        variant: "success",
        title: "Identitas toko disimpan",
        description:
          "Alamat, nomor telepon, dan footer struk GANZU BAKERY berhasil diperbarui.",
      });
      onSaved?.(updated);
      onOpenChange(false);
    } catch (err) {
      const message = getApiErrorMessage(
        err,
        "Gagal menyimpan konfigurasi identitas toko.",
      );
      setError(message);
      toast({
        variant: "error",
        title: "Gagal menyimpan",
        description: message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title="Konfigurasi Identitas Toko & Struk"
      description="Atur nama toko, alamat resmi, nomor telepon, dan catatan footer yang dicetak pada struk pembelian. Kosongkan alamat atau telepon jika belum ingin ditampilkan."
      size="md"
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          Memuat konfigurasi toko...
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="store-name">
                Nama toko <span className="text-destructive">*</span>
              </Label>
              <Input
                id="store-name"
                value={storeName}
                onChange={(e) => {
                  setStoreName(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, storeName: "" }));
                }}
                maxLength={100}
                disabled={submitting}
                required
              />
              {fieldErrors.storeName ? (
                <p className="text-xs text-destructive">
                  {fieldErrors.storeName}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="store-tagline">Tagline toko (opsional)</Label>
              <Input
                id="store-tagline"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Freshly Baked Everyday"
                maxLength={120}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="store-address">Alamat toko (opsional)</Label>
            <Textarea
              id="store-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Isi alamat resmi toko Anda (kosongkan jika tidak ingin dicetak di struk)"
              rows={2}
              maxLength={300}
              disabled={submitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="store-phone">Nomor telepon toko (opsional)</Label>
            <Input
              id="store-phone"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setFieldErrors((prev) => ({ ...prev, phone: "" }));
              }}
              placeholder="Contoh: 0812-3456-7890 (kosongkan jika belum tersedia)"
              maxLength={30}
              disabled={submitting}
            />
            {fieldErrors.phone ? (
              <p className="text-xs text-destructive">{fieldErrors.phone}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="store-footer">Catatan footer struk</Label>
            <Textarea
              id="store-footer"
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              placeholder="Terima kasih telah berbelanja di GANZU BAKERY!"
              rows={2}
              maxLength={300}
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
              {submitting ? "Menyimpan..." : "Simpan Identitas Toko"}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
