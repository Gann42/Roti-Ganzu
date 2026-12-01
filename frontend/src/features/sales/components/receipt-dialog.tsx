"use client";

import { useState } from "react";
import { CheckCircle2, Printer, Store } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { useAuth } from "@/features/auth";
import { StoreSettingsDialog } from "@/features/store-settings";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";
import { formatTaxRate } from "@/lib/ppn";
import type { PaymentMethod, SaleRecord, StoreReceiptInfo } from "@/types/sale";
import type { StoreSettingItem } from "@/types/store-setting";

type ThermalWidth = "58mm" | "80mm";

const paymentMethodLabels: Record<PaymentMethod, string> = {
  CASH: "Tunai (Cash)",
  TRANSFER: "Transfer Bank",
  QRIS: "QRIS",
  DEBIT: "Kartu Debit",
};

interface ReceiptDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sale: SaleRecord | null;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function resolveReceiptSummary(sale: SaleRecord) {
  const effectiveItemDiscountTotal = sale.itemDiscountTotal ?? 0;
  const hasExplicitDisc =
    effectiveItemDiscountTotal > 0 || (sale.globalDiscountAmount ?? 0) > 0;
  const effectiveGlobalDiscount = hasExplicitDisc
    ? (sale.globalDiscountAmount ?? 0)
    : sale.discount;
  const globalDiscLabel =
    sale.globalDiscountType === "PERCENTAGE" && sale.globalDiscountValue > 0
      ? `Diskon Global (${formatTaxRate(sale.globalDiscountValue)}%)`
      : "Diskon Global";
  const subtotalAfterDiscount =
    sale.discount > 0
      ? (sale.taxableAmount ?? Math.max(0, sale.subtotal - sale.discount))
      : sale.subtotal;
  const hasPpn = Boolean(sale.taxEnabled || sale.tax > 0);
  const ppnLabel = `PPN (${formatTaxRate(sale.taxRate)}%)`;

  return {
    effectiveItemDiscountTotal,
    effectiveGlobalDiscount,
    globalDiscLabel,
    subtotalAfterDiscount,
    hasPpn,
    ppnLabel,
  };
}

function buildThermalHtml(sale: SaleRecord, width: ThermalWidth): string {
  const storeName = sale.store?.storeName ?? "GANZU BAKERY";
  const tagline = sale.store?.tagline ?? "Freshly Baked Everyday";
  const address = sale.store?.address ?? "";
  const phone = sale.store?.phone ?? "";
  const footer =
    sale.store?.receiptFooter ??
    "Terima kasih telah berbelanja di GANZU BAKERY!";
  const paymentRef = sale.payments[0]?.referenceNumber ?? null;
  const fontSize = width === "58mm" ? "10px" : "11px";

  const itemsHtml = sale.items
    .map((item) => {
      const itemNet =
        item.netSubtotal ?? Math.max(0, item.subtotal - item.discount);
      const discLabel =
        item.discountType === "PERCENTAGE" && item.discountValue > 0
          ? `Diskon item (${formatTaxRate(item.discountValue)}%)`
          : "Diskon item";

      return `
      <div class="item">
        <div class="item-name">${escapeHtml(item.productName)}</div>
        <div class="row">
          <span>${formatNumber(item.quantity)} ${escapeHtml(item.unit)} x ${escapeHtml(formatCurrency(item.unitPrice))}</span>
          <span>${escapeHtml(formatCurrency(item.subtotal))}</span>
        </div>
        ${
          item.discount > 0
            ? `<div class="row muted"><span>${escapeHtml(discLabel)}</span><span>-${escapeHtml(formatCurrency(item.discount))}</span></div>
        <div class="row bold"><span>Total item</span><span>${escapeHtml(formatCurrency(itemNet))}</span></div>`
            : ""
        }
      </div>`;
    })
    .join("");

  const {
    effectiveItemDiscountTotal,
    effectiveGlobalDiscount,
    globalDiscLabel,
    subtotalAfterDiscount,
    hasPpn,
    ppnLabel,
  } = resolveReceiptSummary(sale);

  const statusLabel =
    sale.paymentMethod === "CASH"
      ? "LUNAS"
      : sale.paymentMethod === "TRANSFER"
        ? "LUNAS (Transfer Bank)"
        : `LUNAS (${paymentMethodLabels[sale.paymentMethod]})`;

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Struk ${escapeHtml(sale.invoiceNumber)} · ${escapeHtml(storeName)}</title>
  <style>
    @page { size: ${width} auto; margin: 0; }
    * { box-sizing: border-box; }
    body {
      width: ${width};
      margin: 0 auto;
      padding: 8px 6px 14px;
      font-family: "Courier New", Courier, monospace;
      font-size: ${fontSize};
      line-height: 1.4;
      color: #111;
      background: #fff;
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .brand { font-size: ${width === "58mm" ? "14px" : "16px"}; font-weight: 700; letter-spacing: 0.06em; }
    .muted { color: #444; font-size: ${width === "58mm" ? "9px" : "10px"}; }
    .divider { border-top: 1px dashed #333; margin: 7px 0; }
    .row { display: flex; justify-content: space-between; gap: 6px; }
    .item { margin-bottom: 5px; }
    .item-name { font-weight: 600; word-break: break-word; }
    .total { font-size: ${width === "58mm" ? "12px" : "13px"}; font-weight: 700; }
    .footer { margin-top: 10px; text-align: center; font-size: ${width === "58mm" ? "9px" : "10px"}; }
  </style>
</head>
<body>
  <div class="center">
    <div class="brand">${escapeHtml(storeName)}</div>
    <div class="muted">${escapeHtml(tagline)}</div>
    ${address ? `<div class="muted">${escapeHtml(address)}</div>` : ""}
    ${phone ? `<div class="muted">Telp: ${escapeHtml(phone)}</div>` : ""}
  </div>

  <div class="divider"></div>
  <div class="row"><span>No. Transaksi</span><span class="bold">${escapeHtml(sale.invoiceNumber)}</span></div>
  <div class="row"><span>Tanggal</span><span>${escapeHtml(formatDateTime(sale.soldAt))}</span></div>
  <div class="row"><span>Kasir</span><span>${escapeHtml(sale.cashier.name)}</span></div>
  ${sale.customerName ? `<div class="row"><span>Pelanggan</span><span>${escapeHtml(sale.customerName)}</span></div>` : ""}

  <div class="divider"></div>
  ${itemsHtml}

  <div class="divider"></div>
  <div class="row"><span>${sale.discount > 0 ? "Subtotal Awal" : "Subtotal"}</span><span>${escapeHtml(formatCurrency(sale.subtotal))}</span></div>
  ${effectiveItemDiscountTotal > 0 ? `<div class="row"><span>Total Diskon Item</span><span>-${escapeHtml(formatCurrency(effectiveItemDiscountTotal))}</span></div>` : ""}
  ${effectiveGlobalDiscount > 0 ? `<div class="row"><span>${escapeHtml(globalDiscLabel)}</span><span>-${escapeHtml(formatCurrency(effectiveGlobalDiscount))}</span></div>` : ""}
  ${sale.discount > 0 ? `<div class="row bold"><span>Subtotal Stlh Diskon</span><span>${escapeHtml(formatCurrency(subtotalAfterDiscount))}</span></div>` : ""}
  ${hasPpn ? `<div class="row"><span>${escapeHtml(ppnLabel)}</span><span>${escapeHtml(formatCurrency(sale.tax))}</span></div>` : ""}
  <div class="row total" style="margin-top:4px;"><span>TOTAL</span><span>${escapeHtml(formatCurrency(sale.totalAmount))}</span></div>

  <div class="divider"></div>
  <div class="row"><span>Metode</span><span class="bold">${escapeHtml(paymentMethodLabels[sale.paymentMethod])}</span></div>
  <div class="row"><span>${sale.paymentMethod === "CASH" ? "Uang Diterima" : "Dibayar"}</span><span>${escapeHtml(formatCurrency(sale.paidAmount))}</span></div>
  ${sale.paymentMethod === "CASH" ? `<div class="row bold"><span>Kembalian</span><span>${escapeHtml(formatCurrency(sale.changeAmount))}</span></div>` : ""}
  ${paymentRef ? `<div class="row"><span>Ref. Bayar</span><span>${escapeHtml(paymentRef)}</span></div>` : ""}
  <div class="row"><span>Status</span><span class="bold">${statusLabel}</span></div>

  <div class="divider"></div>
  <div class="footer">
    <div>${escapeHtml(footer)}</div>
    <div class="muted" style="margin-top:4px;">Simpan struk ini sebagai bukti pembayaran.</div>
  </div>
</body>
</html>`;
}

export function ReceiptDialog({
  open,
  onOpenChange,
  sale,
}: ReceiptDialogProps) {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [paperWidth, setPaperWidth] = useState<ThermalWidth>("80mm");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [storeOverride, setStoreOverride] = useState<StoreReceiptInfo | null>(
    null,
  );

  if (!open || !sale) return null;

  const effectiveStore: StoreReceiptInfo = storeOverride ?? {
    storeName: sale.store?.storeName ?? "GANZU BAKERY",
    tagline: sale.store?.tagline ?? "Freshly Baked Everyday",
    address: sale.store?.address ?? null,
    phone: sale.store?.phone ?? null,
    receiptHeader: sale.store?.receiptHeader ?? null,
    receiptFooter:
      sale.store?.receiptFooter ??
      "Terima kasih telah berbelanja di GANZU BAKERY!",
    taxEnabled: sale.store?.taxEnabled ?? false,
    taxRate: sale.store?.taxRate ?? 0,
  };

  const saleForReceipt: SaleRecord = {
    ...sale,
    store: effectiveStore,
  };

  const storeName = effectiveStore.storeName;
  const tagline = effectiveStore.tagline ?? "Freshly Baked Everyday";
  const address = effectiveStore.address?.trim() || null;
  const phone = effectiveStore.phone?.trim() || null;
  const footer =
    effectiveStore.receiptFooter?.trim() ||
    "Terima kasih telah berbelanja di GANZU BAKERY!";
  const paymentRef = sale.payments[0]?.referenceNumber ?? null;
  const missingStoreContact = !address || !phone;
  const {
    effectiveItemDiscountTotal,
    effectiveGlobalDiscount,
    globalDiscLabel,
    subtotalAfterDiscount,
    hasPpn,
    ppnLabel,
  } = resolveReceiptSummary(sale);

  function handleStoreSaved(updated: StoreSettingItem) {
    setStoreOverride({
      storeName: updated.storeName,
      tagline: updated.tagline,
      address: updated.address,
      phone: updated.phone,
      receiptHeader: updated.receiptHeader,
      receiptFooter: updated.receiptFooter,
      taxEnabled: updated.taxEnabled,
      taxRate: updated.taxRate,
    });
  }

  function handlePrint() {
    if (!sale) return;
    const html = buildThermalHtml(saleForReceipt, paperWidth);

    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";

    const cleanup = () => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    };

    // Pasang handler onload SEBELUM menetapkan srcdoc/appendChild agar tidak
    // terlewat pada browser yang menembakkan event load secara sinkron.
    iframe.onload = () => {
      const win = iframe.contentWindow;
      if (!win) {
        cleanup();
        return;
      }
      win.onafterprint = cleanup;
      win.focus();
      win.print();
      window.setTimeout(cleanup, 60_000);
    };

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
  }

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title="Struk Pembelian · GANZU BAKERY"
      description="Pratinjau struk thermal 58mm atau 80mm. Siap dicetak untuk pelanggan."
      size="md"
    >
      <div className="space-y-4">
        {/* Status + Pilihan Lebar Kertas Thermal */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-secondary/45 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-4" aria-hidden="true" />
            {sale.paymentMethod === "CASH"
              ? `Pembayaran Tunai Lunas · ${sale.invoiceNumber}`
              : sale.paymentMethod === "TRANSFER"
                ? `Pembayaran Transfer Lunas · ${sale.invoiceNumber}`
                : `Pembayaran ${paymentMethodLabels[sale.paymentMethod]} Lunas · ${sale.invoiceNumber}`}
          </div>
          <div className="inline-flex rounded-lg border bg-card p-0.5 text-xs">
            {(["58mm", "80mm"] as const).map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setPaperWidth(size)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  paperWidth === size
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Thermal {size}
              </button>
            ))}
          </div>
        </div>

        {/* Pratinjau Struk Thermal */}
        <div className="flex justify-center overflow-x-auto rounded-xl border border-dashed bg-muted/40 p-4">
          <div
            className={`rounded-lg border bg-white p-4 font-mono text-neutral-900 shadow-sm transition-all ${
              paperWidth === "58mm"
                ? "w-[235px] text-[10.5px]"
                : "w-[315px] text-[11.5px]"
            }`}
          >
            <div className="text-center">
              <p className="text-sm font-bold tracking-wider">{storeName}</p>
              <p className="text-[10px] text-neutral-600">{tagline}</p>
              {address ? (
                <p className="mt-0.5 text-[10px] text-neutral-600">{address}</p>
              ) : null}
              {phone ? (
                <p className="text-[10px] text-neutral-600">Telp: {phone}</p>
              ) : null}
            </div>

            <div className="my-2.5 border-t border-dashed border-neutral-400" />

            <div className="space-y-0.5">
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600">No. Struk</span>
                <span className="font-semibold">{sale.invoiceNumber}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600">Tanggal</span>
                <span>{formatDateTime(sale.soldAt)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-neutral-600">Kasir</span>
                <span className="truncate">{sale.cashier.name}</span>
              </div>
              {sale.customerName ? (
                <div className="flex justify-between gap-2">
                  <span className="text-neutral-600">Pelanggan</span>
                  <span className="truncate">{sale.customerName}</span>
                </div>
              ) : null}
            </div>

            <div className="my-2.5 border-t border-dashed border-neutral-400" />

            <div className="space-y-2">
              {sale.items.map((item) => {
                const itemNet =
                  item.netSubtotal ?? Math.max(0, item.subtotal - item.discount);
                const itemDiscLabel =
                  item.discountType === "PERCENTAGE" && item.discountValue > 0
                    ? `Diskon item (${formatTaxRate(item.discountValue)}%)`
                    : "Diskon item";

                return (
                  <div key={item.id}>
                    <p className="font-semibold leading-tight">
                      {item.productName}
                    </p>
                    <div className="flex justify-between gap-2 text-neutral-700 tabular-nums">
                      <span>
                        {formatNumber(item.quantity)} {item.unit} x{" "}
                        {formatCurrency(item.unitPrice)}
                      </span>
                      <span className="font-medium text-neutral-900">
                        {formatCurrency(item.subtotal)}
                      </span>
                    </div>
                    {item.discount > 0 ? (
                      <>
                        <div className="flex justify-between gap-2 text-[9.5px] text-neutral-600 tabular-nums">
                          <span>{itemDiscLabel}</span>
                          <span>-{formatCurrency(item.discount)}</span>
                        </div>
                        <div className="flex justify-between gap-2 font-semibold text-neutral-900 tabular-nums">
                          <span>Total item</span>
                          <span>{formatCurrency(itemNet)}</span>
                        </div>
                      </>
                    ) : null}
                  </div>
                );
              })}
            </div>

            <div className="my-2.5 border-t border-dashed border-neutral-400" />

            <div className="space-y-0.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-neutral-600">
                  {sale.discount > 0 ? "Subtotal Awal" : "Subtotal"}
                </span>
                <span>{formatCurrency(sale.subtotal)}</span>
              </div>
              {effectiveItemDiscountTotal > 0 ? (
                <div className="flex justify-between">
                  <span className="text-neutral-600">Total Diskon Item</span>
                  <span>-{formatCurrency(effectiveItemDiscountTotal)}</span>
                </div>
              ) : null}
              {effectiveGlobalDiscount > 0 ? (
                <div className="flex justify-between">
                  <span className="text-neutral-600">{globalDiscLabel}</span>
                  <span>-{formatCurrency(effectiveGlobalDiscount)}</span>
                </div>
              ) : null}
              {sale.discount > 0 ? (
                <div className="flex justify-between font-semibold">
                  <span className="text-neutral-700">Subtotal Stlh Diskon</span>
                  <span>{formatCurrency(subtotalAfterDiscount)}</span>
                </div>
              ) : null}
              {hasPpn ? (
                <div className="flex justify-between">
                  <span className="text-neutral-600">{ppnLabel}</span>
                  <span>{formatCurrency(sale.tax)}</span>
                </div>
              ) : null}
              <div className="flex justify-between pt-1 text-xs font-bold">
                <span>TOTAL</span>
                <span>{formatCurrency(sale.totalAmount)}</span>
              </div>
            </div>

            <div className="my-2.5 border-t border-dashed border-neutral-400" />

            <div className="space-y-0.5 tabular-nums">
              <div className="flex justify-between">
                <span className="text-neutral-600">Metode</span>
                <span className="font-semibold">
                  {paymentMethodLabels[sale.paymentMethod]}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600">
                  {sale.paymentMethod === "CASH" ? "Uang Diterima" : "Dibayar"}
                </span>
                <span>{formatCurrency(sale.paidAmount)}</span>
              </div>
              {sale.paymentMethod === "CASH" ? (
                <div className="flex justify-between font-bold">
                  <span>Kembalian</span>
                  <span>{formatCurrency(sale.changeAmount)}</span>
                </div>
              ) : null}
              {paymentRef ? (
                <div className="flex justify-between">
                  <span className="text-neutral-600">Ref. Bayar</span>
                  <span className="truncate">{paymentRef}</span>
                </div>
              ) : null}
            </div>

            <div className="my-2.5 border-t border-dashed border-neutral-400" />

            <div className="text-center text-[10px] text-neutral-600">
              <p className="font-medium text-neutral-800">{footer}</p>
              <p className="mt-0.5">Simpan struk sebagai bukti pembelian.</p>
            </div>
          </div>
        </div>

        {/* Informasi non-cetak bila alamat/telepon toko belum diisi (khusus Admin) */}
        {isAdmin && missingStoreContact ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-primary/30 bg-secondary/40 px-3 py-2 text-xs">
            <span className="text-muted-foreground">
              Alamat atau nomor telepon toko belum diatur (tidak dicetak sampai
              Anda mengisinya).
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClick={() => setSettingsOpen(true)}
            >
              <Store className="size-3.5" aria-hidden="true" />
              Atur Identitas Toko
            </Button>
          </div>
        ) : null}

        {/* Actions */}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          {isAdmin && !missingStoreContact ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs text-muted-foreground"
              onClick={() => setSettingsOpen(true)}
            >
              <Store className="size-3.5" aria-hidden="true" />
              Ubah Identitas Toko
            </Button>
          ) : (
            <span />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Tutup
            </Button>
            <Button type="button" onClick={handlePrint}>
              <Printer aria-hidden="true" />
              Cetak Struk ({paperWidth})
            </Button>
          </div>
        </div>
      </div>

      {isAdmin ? (
        <StoreSettingsDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          onSaved={handleStoreSaved}
        />
      ) : null}
    </Dialog>
  );
}
