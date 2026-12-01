"use client";

import { Barcode, Croissant, Pencil, Wheat } from "lucide-react";

import { ProductImage } from "@/components/shared/product-image";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { ProductItem } from "@/types/product";

interface ProductDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: ProductItem | null;
  isAdmin: boolean;
  onEdit?: (item: ProductItem) => void;
}

export function ProductDetailDialog({
  open,
  onOpenChange,
  product,
  isAdmin,
  onEdit,
}: ProductDetailDialogProps) {
  if (!open || !product) {
    return null;
  }

  const isRawMaterial = product.productType === "RAW_MATERIAL";
  const hasMargin =
    isAdmin &&
    !isRawMaterial &&
    product.costPrice !== null &&
    product.sellingPrice > 0;
  const marginValue = hasMargin
    ? product.sellingPrice - (product.costPrice ?? 0)
    : 0;
  const marginPct = hasMargin
    ? Math.round((marginValue / product.sellingPrice) * 100)
    : 0;

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={product.name}
      description={`SKU ${product.sku}${product.barcode ? ` · Barcode ${product.barcode}` : ""}`}
      size="md"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="outline"
            className="gap-1 bg-muted/60 text-[11px] font-medium"
          >
            {isRawMaterial ? (
              <>
                <Wheat className="size-3" aria-hidden="true" />
                Bahan Baku
              </>
            ) : (
              <>
                <Croissant className="size-3" aria-hidden="true" />
                Produk Jadi
              </>
            )}
          </Badge>
          <Badge variant="secondary" className="text-[11px]">
            {product.category.name}
          </Badge>
          {product.isActive ? (
            <Badge variant="success" className="text-[11px]">
              Tersedia
            </Badge>
          ) : (
            <Badge variant="muted" className="text-[11px]">
              Tidak Tersedia
            </Badge>
          )}
          {product.barcode ? (
            <Badge variant="outline" className="gap-1 font-mono text-[11px]">
              <Barcode className="size-3" aria-hidden="true" />
              {product.barcode}
            </Badge>
          ) : null}
        </div>

        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-border/80 bg-muted/35">
          <ProductImage
            imageUrl={product.imageUrl}
            name={product.name}
            categoryName={product.category.name}
            variant="card"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-border/80 bg-muted/30 p-3.5 text-sm sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
              {product.discountEnabled && product.discountAmount > 0
                ? "Harga Normal"
                : "Harga Jual"}
            </p>
            {product.discountEnabled && product.discountAmount > 0 ? (
              <div className="mt-0.5 space-y-0.5 tabular-nums">
                <p className="text-xs text-muted-foreground line-through">
                  {formatCurrency(product.sellingPrice)}
                </p>
                <p className="font-semibold text-success">
                  {formatCurrency(product.discountedPrice)}
                </p>
                <p className="text-[11px] text-success">
                  Diskon{" "}
                  {product.discountType === "PERCENTAGE"
                    ? `${product.discountValue}%`
                    : formatCurrency(product.discountValue)}{" "}
                  (Aktif)
                </p>
              </div>
            ) : (
              <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                {isRawMaterial && product.sellingPrice === 0
                  ? "Tidak dijual POS"
                  : formatCurrency(product.sellingPrice)}
              </p>
            )}
          </div>

          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
              Stok Tersedia
            </p>
            <p className="mt-0.5 font-semibold text-foreground tabular-nums">
              {formatNumber(product.stock)} {product.unit}
            </p>
            <p className="text-[11px] text-muted-foreground tabular-nums">
              Min. {formatNumber(product.minStock)} {product.unit}
            </p>
          </div>

          {isAdmin && product.costPrice !== null ? (
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                Modal & Margin
              </p>
              <p className="mt-0.5 font-semibold text-foreground tabular-nums">
                {formatCurrency(product.costPrice)}
              </p>
              {hasMargin ? (
                <p className="text-[11px] text-success tabular-nums">
                  +{formatCurrency(marginValue)} ({marginPct}%)
                </p>
              ) : null}
            </div>
          ) : (
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
                Satuan
              </p>
              <p className="mt-0.5 font-semibold text-foreground">
                {product.unit}
              </p>
            </div>
          )}
        </div>

        {isAdmin && product.supplier ? (
          <div className="flex items-center justify-between rounded-lg border border-border/70 px-3 py-2 text-xs">
            <span className="text-muted-foreground">Supplier</span>
            <span className="font-medium text-foreground">
              {product.supplier.name}
            </span>
          </div>
        ) : null}

        {product.description ? (
          <div className="rounded-lg border border-border/70 bg-card p-3 text-xs leading-relaxed text-muted-foreground">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-foreground">
              Catatan Produk
            </p>
            <p>{product.description}</p>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
          {isAdmin && onEdit ? (
            <Button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onEdit(product);
              }}
            >
              <Pencil className="size-4" aria-hidden="true" />
              Edit & Ganti Foto
            </Button>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
