"use client";

import { useRef, useState } from "react";
import {
  Croissant,
  ImagePlus,
  LoaderCircle,
  Save,
  Trash2,
  Wheat,
} from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { resolveAssetUrl } from "@/lib/api-client";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency } from "@/lib/format";
import type { CategoryItem } from "@/types/category";
import type {
  ProductItem,
  ProductPayload,
  ProductType,
} from "@/types/product";
import type { SupplierItem } from "@/types/supplier";

import { uploadProductImage } from "../api/products-api";

interface ProductFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: ProductItem | null;
  categories: CategoryItem[];
  suppliers: SupplierItem[];
  submitting: boolean;
  error?: string | null;
  onSubmit: (input: ProductPayload) => Promise<void>;
}

const skuPattern = /^[A-Za-z0-9\-_.]+$/;
const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp"] as const;
type AllowedMime = (typeof allowedMimeTypes)[number];

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIndex = result.indexOf(",");
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.readAsDataURL(file);
  });
}

export function ProductFormDialog(props: ProductFormDialogProps) {
  if (!props.open) return null;

  return (
    <ProductFormContent key={props.initial?.id ?? "new-product"} {...props} />
  );
}

function ProductFormContent({
  onOpenChange,
  initial,
  categories,
  suppliers,
  submitting,
  error,
  onSubmit,
}: ProductFormDialogProps) {
  const isEditing = Boolean(initial);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(initial?.name ?? "");
  const [sku, setSku] = useState(initial?.sku ?? "");
  const [barcode, setBarcode] = useState(initial?.barcode ?? "");
  const [productType, setProductType] = useState<ProductType>(
    initial?.productType ?? "FINISHED_GOOD",
  );
  const [categoryId, setCategoryId] = useState(
    initial?.categoryId ?? categories[0]?.id ?? "",
  );
  const [supplierId, setSupplierId] = useState(initial?.supplierId ?? "");
  const [unit, setUnit] = useState(initial?.unit ?? "pcs");
  const [costPrice, setCostPrice] = useState(
    initial?.costPrice !== null && initial?.costPrice !== undefined
      ? String(initial.costPrice)
      : "0",
  );
  const [sellingPrice, setSellingPrice] = useState(
    initial ? String(initial.sellingPrice) : "",
  );
  const [stock, setStock] = useState(initial ? String(initial.stock) : "0");
  const [minStock, setMinStock] = useState(
    initial ? String(initial.minStock) : "5",
  );
  const [description, setDescription] = useState(initial?.description ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [isActive, setIsActive] = useState(initial ? initial.isActive : true);

  const isRawMaterial = productType === "RAW_MATERIAL";

  function handleSelectProductType(nextType: ProductType) {
    setProductType(nextType);
    clearError("sellingPrice");
    if (nextType === "RAW_MATERIAL") {
      if (sellingPrice.trim() === "") {
        setSellingPrice("0");
      }
    } else if (sellingPrice.trim() === "0") {
      setSellingPrice("");
    }
  }

  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function clearError(field: string) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadError(null);

    if (!allowedMimeTypes.includes(file.type as AllowedMime)) {
      setUploadError("Format gambar harus JPG, PNG, atau WEBP.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      setUploadError("Ukuran gambar maksimal 2 MB.");
      event.target.value = "";
      return;
    }

    setUploadingImage(true);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const uploaded = await uploadProductImage({
        fileName: file.name,
        mimeType: file.type as AllowedMime,
        dataBase64,
      });
      setImageUrl(uploaded.imageUrl);
      clearError("imageUrl");
    } catch (err) {
      setUploadError(
        getApiErrorMessage(err, "Gagal mengunggah gambar produk."),
      );
    } finally {
      setUploadingImage(false);
      event.target.value = "";
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    const trimmedName = name.trim();
    const trimmedSku = sku.trim().toUpperCase();
    const trimmedBarcode = barcode.trim();
    const trimmedUnit = unit.trim() || "pcs";
    const trimmedDesc = description.trim();
    const trimmedImage = imageUrl.trim();

    const parsedCost = Number(costPrice);
    const parsedSelling =
      isRawMaterial && sellingPrice.trim() === "" ? 0 : Number(sellingPrice);
    const parsedStock = Number(stock);
    const parsedMinStock = Number(minStock);

    if (trimmedName.length < 2) {
      nextErrors.name = "Nama produk minimal 2 karakter.";
    }

    if (trimmedSku.length < 2) {
      nextErrors.sku = "SKU produk minimal 2 karakter.";
    } else if (!skuPattern.test(trimmedSku)) {
      nextErrors.sku =
        "SKU hanya boleh berisi huruf, angka, '-', '_', atau '.'.";
    }

    if (trimmedBarcode && trimmedBarcode.length < 3) {
      nextErrors.barcode = "Barcode minimal 3 karakter jika diisi.";
    }

    if (!categoryId) {
      nextErrors.categoryId = "Kategori produk wajib dipilih.";
    }

    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
      nextErrors.costPrice = "Harga pokok / modal tidak boleh negatif.";
    }

    if (isRawMaterial) {
      if (!Number.isFinite(parsedSelling) || parsedSelling < 0) {
        nextErrors.sellingPrice =
          "Harga jual bahan baku tidak boleh negatif (boleh 0).";
      }
    } else if (!Number.isFinite(parsedSelling) || parsedSelling <= 0) {
      nextErrors.sellingPrice = "Harga jual produk jadi wajib lebih dari 0.";
    }

    if (!Number.isInteger(parsedStock) || parsedStock < 0) {
      nextErrors.stock = "Stok harus berupa bilangan bulat minimal 0.";
    }

    if (!Number.isInteger(parsedMinStock) || parsedMinStock < 0) {
      nextErrors.minStock =
        "Batas minimum stok harus berupa bilangan bulat minimal 0.";
    }

    if (
      trimmedImage &&
      !trimmedImage.startsWith("/uploads/products/") &&
      !trimmedImage.startsWith("/products/") &&
      !/^https?:\/\/.+/i.test(trimmedImage)
    ) {
      nextErrors.imageUrl =
        "URL gambar harus berupa aset /products/..., hasil unggahan /uploads/products/..., atau URL http(s) yang valid.";
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    await onSubmit({
      name: trimmedName,
      sku: trimmedSku,
      barcode: trimmedBarcode || null,
      productType,
      categoryId,
      supplierId: supplierId || null,
      description: trimmedDesc || null,
      unit: trimmedUnit,
      costPrice: parsedCost,
      sellingPrice: parsedSelling,
      stock: parsedStock,
      minStock: parsedMinStock,
      imageUrl: trimmedImage || null,
      isActive,
    });
  }

  const numericCost = Number(costPrice);
  const numericSell = Number(sellingPrice);
  const hasMarginPreview =
    !isRawMaterial &&
    Number.isFinite(numericCost) &&
    Number.isFinite(numericSell) &&
    numericSell > 0;
  const marginAmount = hasMarginPreview ? numericSell - numericCost : 0;
  const marginPercent =
    hasMarginPreview && numericSell > 0
      ? Math.round((marginAmount / numericSell) * 100)
      : 0;

  const previewSrc = resolveAssetUrl(imageUrl);

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting && !uploadingImage) onOpenChange(nextOpen);
      }}
      title={isEditing ? `Edit Produk · ${initial?.name}` : "Tambah Produk Baru"}
      description={
        isEditing
          ? "Perbarui harga, stok, kategori, atau foto produk GANZU BAKERY."
          : "Tambahkan roti, kue, pastry, cookies, donat, atau minuman ke katalog GANZU BAKERY."
      }
      size="lg"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {/* Upload Gambar Produk */}
        <div className="rounded-lg border border-border/80 bg-muted/35 p-3.5">
          <Label className="text-xs font-medium text-foreground">
            Gambar produk (opsional)
          </Label>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex aspect-[4/3] w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-card">
              {previewSrc ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={previewSrc}
                  alt={name || "Preview produk"}
                  className="size-full object-cover"
                />
              ) : (
                <Croissant
                  className="size-7 text-muted-foreground/60"
                  aria-hidden="true"
                />
              )}
            </div>

            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingImage || submitting}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadingImage ? (
                    <LoaderCircle className="animate-spin" aria-hidden="true" />
                  ) : (
                    <ImagePlus aria-hidden="true" />
                  )}
                  {uploadingImage ? "Mengunggah..." : "Upload Gambar"}
                </Button>
                {imageUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    disabled={uploadingImage || submitting}
                    onClick={() => setImageUrl("")}
                  >
                    <Trash2 aria-hidden="true" />
                    Hapus
                  </Button>
                ) : null}
              </div>
              <Input
                id="product-image-url"
                value={imageUrl}
                onChange={(e) => {
                  setImageUrl(e.target.value);
                  clearError("imageUrl");
                }}
                placeholder="Atau tempel path /products/... atau URL https://... (JPG/PNG/WEBP maks. 2 MB)"
                disabled={submitting || uploadingImage}
                className="h-8 text-xs"
              />
              {uploadError ? (
                <p className="text-xs text-destructive">{uploadError}</p>
              ) : null}
              {fieldErrors.imageUrl ? (
                <p className="text-xs text-destructive">
                  {fieldErrors.imageUrl}
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* Tipe Produk */}
        <div className="space-y-2">
          <Label id="product-type-label">
            Tipe produk <span className="text-destructive">*</span>
          </Label>
          <div
            role="radiogroup"
            aria-labelledby="product-type-label"
            className="grid gap-2.5 sm:grid-cols-2"
          >
            <button
              type="button"
              role="radio"
              aria-checked={productType === "FINISHED_GOOD"}
              data-product-type="FINISHED_GOOD"
              disabled={submitting}
              onClick={() => handleSelectProductType("FINISHED_GOOD")}
              className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                productType === "FINISHED_GOOD"
                  ? "border-primary bg-primary/8 ring-1 ring-primary/25"
                  : "border-border bg-card hover:bg-secondary/40"
              }`}
            >
              <span
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${
                  productType === "FINISHED_GOOD"
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground"
                }`}
              >
                <Croissant className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">
                  Produk Jadi
                </span>
                <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                  Dijual melalui POS Kasir. Wajib memiliki harga jual lebih dari
                  Rp 0.
                </span>
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={productType === "RAW_MATERIAL"}
              data-product-type="RAW_MATERIAL"
              disabled={submitting}
              onClick={() => handleSelectProductType("RAW_MATERIAL")}
              className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                productType === "RAW_MATERIAL"
                  ? "border-amber-700/70 bg-amber-500/12 ring-1 ring-amber-700/25"
                  : "border-border bg-card hover:bg-secondary/40"
              }`}
            >
              <span
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${
                  productType === "RAW_MATERIAL"
                    ? "bg-amber-700 text-white"
                    : "bg-secondary text-muted-foreground"
                }`}
              >
                <Wheat className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">
                  Bahan Baku
                </span>
                <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
                  Untuk resep &amp; produksi. Tidak muncul di POS Kasir dan
                  harga jual boleh Rp 0.
                </span>
              </span>
            </button>
          </div>
        </div>

        {/* Informasi Utama */}
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="product-name">
              Nama produk <span className="text-destructive">*</span>
            </Label>
            <Input
              id="product-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearError("name");
              }}
              placeholder={
                isRawMaterial
                  ? "Contoh: Tepung Terigu Protein Tinggi"
                  : "Contoh: Classic Butter Croissant"
              }
              maxLength={150}
              aria-invalid={Boolean(fieldErrors.name)}
              disabled={submitting}
              required
            />
            {fieldErrors.name ? (
              <p className="text-xs text-destructive">{fieldErrors.name}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="product-sku">
              SKU / Kode produk <span className="text-destructive">*</span>
            </Label>
            <Input
              id="product-sku"
              value={sku}
              onChange={(e) => {
                setSku(e.target.value);
                clearError("sku");
              }}
              placeholder="Contoh: GB-PS-001"
              maxLength={50}
              aria-invalid={Boolean(fieldErrors.sku)}
              disabled={submitting}
              required
            />
            {fieldErrors.sku ? (
              <p className="text-xs text-destructive">{fieldErrors.sku}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="product-barcode">Barcode (opsional)</Label>
            <Input
              id="product-barcode"
              value={barcode}
              onChange={(e) => {
                setBarcode(e.target.value);
                clearError("barcode");
              }}
              placeholder="Contoh: 899001000001"
              maxLength={64}
              aria-invalid={Boolean(fieldErrors.barcode)}
              disabled={submitting}
            />
            {fieldErrors.barcode ? (
              <p className="text-xs text-destructive">{fieldErrors.barcode}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="product-category">
              Kategori <span className="text-destructive">*</span>
            </Label>
            <Select
              id="product-category"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                clearError("categoryId");
              }}
              aria-invalid={Boolean(fieldErrors.categoryId)}
              disabled={submitting}
            >
              <option value="">Pilih kategori...</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                  {!cat.isActive ? " (Nonaktif)" : ""}
                </option>
              ))}
            </Select>
            {fieldErrors.categoryId ? (
              <p className="text-xs text-destructive">
                {fieldErrors.categoryId}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="product-supplier">Supplier (opsional)</Label>
            <Select
              id="product-supplier"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              disabled={submitting}
            >
              <option value="">Tanpa supplier</option>
              {suppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name}
                  {!sup.isActive ? " (Nonaktif)" : ""}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {/* Harga & Margin */}
        <div className="grid gap-3.5 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="product-cost">
              Modal / Harga pokok (Rp){" "}
              <span className="text-destructive">*</span>
            </Label>
            <Input
              id="product-cost"
              type="number"
              inputMode="numeric"
              min={0}
              step={100}
              value={costPrice}
              onChange={(e) => {
                setCostPrice(e.target.value);
                clearError("costPrice");
              }}
              placeholder="11000"
              aria-invalid={Boolean(fieldErrors.costPrice)}
              disabled={submitting}
              required
            />
            {fieldErrors.costPrice ? (
              <p className="text-xs text-destructive">
                {fieldErrors.costPrice}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="product-selling">
              Harga jual (Rp){" "}
              {isRawMaterial ? (
                <span className="text-[11px] font-normal text-muted-foreground">
                  (boleh 0)
                </span>
              ) : (
                <span className="text-destructive">*</span>
              )}
            </Label>
            <Input
              id="product-selling"
              type="number"
              inputMode="numeric"
              min={isRawMaterial ? 0 : 100}
              step={isRawMaterial ? 1 : 100}
              value={sellingPrice}
              onChange={(e) => {
                setSellingPrice(e.target.value);
                clearError("sellingPrice");
              }}
              placeholder={isRawMaterial ? "0" : "22000"}
              aria-invalid={Boolean(fieldErrors.sellingPrice)}
              disabled={submitting}
              required={!isRawMaterial}
            />
            {fieldErrors.sellingPrice ? (
              <p className="text-xs text-destructive">
                {fieldErrors.sellingPrice}
              </p>
            ) : isRawMaterial ? (
              <p className="text-[11px] text-muted-foreground">
                Tidak dijual di POS Kasir.
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="product-unit">Satuan</Label>
            <Input
              id="product-unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder={
                isRawMaterial
                  ? "gram / ml / butir / pcs"
                  : "pcs / box / slice / cup"
              }
              maxLength={30}
              disabled={submitting}
            />
            {isRawMaterial ? (
              <p className="text-[11px] text-muted-foreground">
                Gunakan satuan dasar konsisten (mis. gram, ml, butir).
              </p>
            ) : null}
          </div>
        </div>

        {hasMarginPreview ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-secondary/40 px-3 py-2 text-xs">
            <span className="text-muted-foreground">
              Estimasi margin kotor per {unit.trim() || "pcs"}:
            </span>
            <span
              className={
                marginAmount >= 0
                  ? "font-semibold text-emerald-700 dark:text-emerald-300"
                  : "font-semibold text-destructive"
              }
            >
              {formatCurrency(marginAmount)} ({marginPercent}%)
            </span>
          </div>
        ) : null}

        {/* Stok & Ketersediaan */}
        <div className="grid gap-3.5 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="product-stock">
              Stok produk <span className="text-destructive">*</span>
            </Label>
            <Input
              id="product-stock"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={stock}
              onChange={(e) => {
                setStock(e.target.value);
                clearError("stock");
              }}
              aria-invalid={Boolean(fieldErrors.stock)}
              disabled={submitting}
              required
            />
            {fieldErrors.stock ? (
              <p className="text-xs text-destructive">{fieldErrors.stock}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="product-min-stock">
              Batas minimum stok <span className="text-destructive">*</span>
            </Label>
            <Input
              id="product-min-stock"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={minStock}
              onChange={(e) => {
                setMinStock(e.target.value);
                clearError("minStock");
              }}
              aria-invalid={Boolean(fieldErrors.minStock)}
              disabled={submitting}
              required
            />
            {fieldErrors.minStock ? (
              <p className="text-xs text-destructive">{fieldErrors.minStock}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="product-status">Status ketersediaan</Label>
            <Select
              id="product-status"
              value={isActive ? "true" : "false"}
              onChange={(e) => setIsActive(e.target.value === "true")}
              disabled={submitting}
            >
              <option value="true">Tersedia</option>
              <option value="false">Tidak Tersedia</option>
            </Select>
          </div>
        </div>

        {/* Deskripsi */}
        <div className="space-y-1.5">
          <Label htmlFor="product-description">Deskripsi produk</Label>
          <Textarea
            id="product-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Keterangan rasa, bahan unggulan, atau ukuran porsi..."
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
            disabled={submitting || uploadingImage}
          >
            Batal
          </Button>
          <Button type="submit" disabled={submitting || uploadingImage}>
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Save aria-hidden="true" />
            )}
            {submitting
              ? "Menyimpan..."
              : isEditing
                ? "Simpan Perubahan"
                : "Tambah Produk"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
