"use client";

import { useEffect, useMemo, useState } from "react";
import { LoaderCircle, Lock, Percent, Save, Store } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency } from "@/lib/format";
import { calculateSalePpn, formatTaxRate } from "@/lib/ppn";
import type { StoreSettingItem } from "@/types/store-setting";

import {
  getStoreSetting,
  updateStoreSetting,
} from "../api/store-settings-api";

interface StoreSettingsFormProps {
  canEdit: boolean;
  onSaved?: (updated: StoreSettingItem) => void;
  onCancel?: () => void;
  compact?: boolean;
}

const phonePattern = /^[0-9+\-\s()]{6,30}$/;

export function StoreSettingsForm({
  canEdit,
  onSaved,
  onCancel,
  compact = false,
}: StoreSettingsFormProps) {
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
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [taxRateInput, setTaxRateInput] = useState("11");
  const [maxDiscountPercentInput, setMaxDiscountPercentInput] = useState("20");
  const [maxDiscountAmountInput, setMaxDiscountAmountInput] = useState("50000");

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
        setTaxEnabled(Boolean(data.taxEnabled));
        setTaxRateInput(
          String(
            Number.isFinite(data.taxRate) && data.taxRate >= 0
              ? data.taxRate
              : 11,
          ),
        );
        setMaxDiscountPercentInput(
          String(
            Number.isFinite(data.cashierMaxDiscountPercent) &&
              data.cashierMaxDiscountPercent >= 0
              ? data.cashierMaxDiscountPercent
              : 20,
          ),
        );
        setMaxDiscountAmountInput(
          String(
            Number.isFinite(data.cashierMaxDiscountAmount) &&
              data.cashierMaxDiscountAmount >= 0
              ? data.cashierMaxDiscountAmount
              : 50_000,
          ),
        );
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(
          getApiErrorMessage(err, "Gagal memuat konfigurasi toko & PPN."),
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

  const parsedTaxRate = useMemo(() => {
    const val = Number(taxRateInput);
    if (!Number.isFinite(val)) return 0;
    return Math.min(100, Math.max(0, Math.round(val * 100) / 100));
  }, [taxRateInput]);

  const samplePpn = useMemo(
    () =>
      calculateSalePpn({
        subtotal: 100_000,
        discount: 10_000,
        taxEnabled,
        taxRate: parsedTaxRate,
      }),
    [taxEnabled, parsedTaxRate],
  );

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) return;

    const nextErrors: Record<string, string> = {};
    const trimmedName = storeName.trim();
    const trimmedPhone = phone.trim();
    const rawRate = Number(taxRateInput);
    const rawMaxDiscountPct = Number(maxDiscountPercentInput);
    const rawMaxDiscountAmt = Number(maxDiscountAmountInput);

    if (trimmedName.length < 2) {
      nextErrors.storeName = "Nama toko minimal 2 karakter.";
    }

    if (trimmedPhone && !phonePattern.test(trimmedPhone)) {
      nextErrors.phone =
        "Nomor telepon hanya boleh 6–30 karakter (angka, spasi, +, -, atau tanda kurung).";
    }

    if (
      taxRateInput.trim() === "" ||
      !Number.isFinite(rawRate) ||
      rawRate < 0 ||
      rawRate > 100
    ) {
      nextErrors.taxRate = "Persentase PPN harus antara 0% hingga 100%.";
    }

    if (
      maxDiscountPercentInput.trim() === "" ||
      !Number.isFinite(rawMaxDiscountPct) ||
      rawMaxDiscountPct < 0 ||
      rawMaxDiscountPct > 100
    ) {
      nextErrors.cashierMaxDiscountPercent =
        "Batas diskon persentase Kasir harus antara 0% hingga 100%.";
    }

    if (
      maxDiscountAmountInput.trim() === "" ||
      !Number.isFinite(rawMaxDiscountAmt) ||
      rawMaxDiscountAmt < 0
    ) {
      nextErrors.cashierMaxDiscountAmount =
        "Batas diskon nominal Kasir tidak boleh negatif.";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const roundedRate = Math.round(rawRate * 100) / 100;
    const roundedMaxPct = Math.round(rawMaxDiscountPct * 100) / 100;
    const roundedMaxAmt = Math.round(rawMaxDiscountAmt * 100) / 100;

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
        taxEnabled,
        taxRate: roundedRate,
        cashierMaxDiscountPercent: roundedMaxPct,
        cashierMaxDiscountAmount: roundedMaxAmt,
      });

      setTaxEnabled(Boolean(updated.taxEnabled));
      setTaxRateInput(String(updated.taxRate));
      setMaxDiscountPercentInput(String(updated.cashierMaxDiscountPercent));
      setMaxDiscountAmountInput(String(updated.cashierMaxDiscountAmount));

      toast({
        variant: "success",
        title: "Pengaturan toko disimpan",
        description: updated.taxEnabled
          ? `Identitas toko diperbarui. PPN aktif sebesar ${formatTaxRate(updated.taxRate)}%.`
          : "Identitas toko diperbarui. PPN dalam status nonaktif.",
      });
      onSaved?.(updated);
    } catch (err) {
      const message = getApiErrorMessage(
        err,
        "Gagal menyimpan pengaturan toko & PPN.",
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

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        Memuat konfigurasi toko &amp; PPN...
      </div>
    );
  }

  const disabled = submitting || !canEdit;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {!canEdit ? (
        <Alert>
          <Lock className="size-4" aria-hidden="true" />
          <AlertDescription className="text-xs">
            Mode lihat saja: hanya <strong>ADMIN</strong> yang dapat mengubah
            pengaturan PPN dan identitas toko. Kasir dapat memantau status PPN
            yang berlaku pada POS.
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Bagian Pengaturan PPN */}
      <div className="space-y-3 rounded-xl border border-border bg-secondary/35 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Percent className="size-4 text-primary" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-foreground">
                Pengaturan PPN (Pajak Penjualan)
              </h3>
              <Badge variant={taxEnabled ? "success" : "muted"}>
                {taxEnabled ? "PPN Aktif" : "PPN Nonaktif"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {taxEnabled
                ? "PPN dihitung otomatis pada transaksi POS berdasarkan (Subtotal − Diskon)."
                : "PPN tidak dihitung dan tidak ditampilkan sebagai biaya tambahan pada POS maupun struk."}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            id="ppn-toggle-switch"
            aria-checked={taxEnabled}
            aria-label="Toggle PPN Aktif atau Nonaktif"
            disabled={disabled}
            onClick={() => setTaxEnabled((prev) => !prev)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              taxEnabled
                ? "border-primary bg-primary"
                : "border-border bg-muted"
            } ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
          >
            <span
              className={`pointer-events-none inline-block size-5 rounded-full bg-white shadow-sm transition-transform ${
                taxEnabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)]">
          <div className="space-y-1.5">
            <Label htmlFor="store-tax-rate">Persentase PPN (%)</Label>
            <div className="relative">
              <Input
                id="store-tax-rate"
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="0.01"
                value={taxRateInput}
                onChange={(e) => {
                  setTaxRateInput(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, taxRate: "" }));
                }}
                disabled={disabled}
                className="pr-8 tabular-nums"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                %
              </span>
            </div>
            {fieldErrors.taxRate ? (
              <p className="text-xs text-destructive">{fieldErrors.taxRate}</p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Nilai awal 11% (0%–100%).
              </p>
            )}
          </div>

          <div className="rounded-lg border border-border/80 bg-card p-3 text-xs tabular-nums">
            <p className="font-semibold text-foreground">
              Simulasi Perhitungan POS (Contoh)
            </p>
            <div className="mt-1.5 space-y-0.5 text-muted-foreground">
              <div className="flex justify-between">
                <span>Subtotal − Diskon (Rp 100.000 − Rp 10.000)</span>
                <span className="font-medium text-foreground">
                  {formatCurrency(samplePpn.taxableAmount)}
                </span>
              </div>
              {samplePpn.taxEnabled ? (
                <div className="flex justify-between text-primary">
                  <span>PPN ({formatTaxRate(samplePpn.taxRate)}%)</span>
                  <span className="font-semibold">
                    +{formatCurrency(samplePpn.taxAmount)}
                  </span>
                </div>
              ) : (
                <div className="flex justify-between">
                  <span>PPN</span>
                  <span>Tidak dikenakan (Nonaktif)</span>
                </div>
              )}
              <div className="flex justify-between border-t border-border/70 pt-1 font-bold text-foreground">
                <span>Total Pembayaran</span>
                <span>{formatCurrency(samplePpn.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bagian Batas Maksimal Diskon Kasir */}
      <div className="space-y-3 rounded-xl border border-border bg-secondary/25 p-4">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-foreground">
            Batas Maksimal Diskon Kasir
          </h3>
          <p className="text-xs text-muted-foreground">
            Admin dapat memberikan diskon hingga 100%. Kasir dibatasi sesuai
            persentase dan nominal maksimal berikut (berlaku per item maupun
            total diskon transaksi).
          </p>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cashier-max-discount-percent">
              Batas Diskon Kasir (%)
            </Label>
            <div className="relative">
              <Input
                id="cashier-max-discount-percent"
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="0.01"
                value={maxDiscountPercentInput}
                onChange={(e) => {
                  setMaxDiscountPercentInput(e.target.value);
                  setFieldErrors((prev) => ({
                    ...prev,
                    cashierMaxDiscountPercent: "",
                  }));
                }}
                disabled={disabled}
                className="pr-8 tabular-nums"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                %
              </span>
            </div>
            {fieldErrors.cashierMaxDiscountPercent ? (
              <p className="text-xs text-destructive">
                {fieldErrors.cashierMaxDiscountPercent}
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Default 20% (isi 0% untuk menonaktifkan diskon Kasir).
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cashier-max-discount-amount">
              Batas Nominal Diskon Kasir (Rp)
            </Label>
            <Input
              id="cashier-max-discount-amount"
              type="number"
              inputMode="numeric"
              min={0}
              step={1000}
              value={maxDiscountAmountInput}
              onChange={(e) => {
                setMaxDiscountAmountInput(e.target.value);
                setFieldErrors((prev) => ({
                  ...prev,
                  cashierMaxDiscountAmount: "",
                }));
              }}
              disabled={disabled}
              className="tabular-nums"
            />
            {fieldErrors.cashierMaxDiscountAmount ? (
              <p className="text-xs text-destructive">
                {fieldErrors.cashierMaxDiscountAmount}
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Default Rp 50.000 per transaksi.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Bagian Identitas Toko & Struk */}
      <div className="space-y-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <Store className="size-3.5" aria-hidden="true" />
          Identitas Toko &amp; Struk
        </div>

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
              disabled={disabled}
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
              disabled={disabled}
            />
          </div>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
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
              placeholder="Contoh: 0812-3456-7890"
              maxLength={30}
              disabled={disabled}
            />
            {fieldErrors.phone ? (
              <p className="text-xs text-destructive">{fieldErrors.phone}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="store-address">Alamat toko (opsional)</Label>
            <Textarea
              id="store-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Isi alamat resmi toko Anda"
              rows={compact ? 1 : 2}
              maxLength={300}
              disabled={disabled}
            />
          </div>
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
            disabled={disabled}
          />
        </div>
      </div>

      {canEdit || onCancel ? (
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          {onCancel ? (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={submitting}
            >
              {canEdit ? "Batal" : "Tutup"}
            </Button>
          ) : null}
          {canEdit ? (
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <Save aria-hidden="true" />
              )}
              {submitting ? "Menyimpan..." : "Simpan Pengaturan"}
            </Button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
