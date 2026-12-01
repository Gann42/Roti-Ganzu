import { requireBakeryPrisma } from "../../lib/bakery-prisma.js";
import type { UpdateStoreSettingInput } from "./store-setting.schema.js";

const STORE_SETTING_ID = "ganzu-bakery-main";

export interface StoreSettingDTO {
  id: string;
  storeName: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  receiptHeader: string | null;
  receiptFooter: string | null;
  taxEnabled: boolean;
  taxRate: number;
  cashierMaxDiscountPercent: number;
  cashierMaxDiscountAmount: number;
  updatedAt: Date | null;
}

const defaultStoreSetting: StoreSettingDTO = {
  id: STORE_SETTING_ID,
  storeName: "GANZU BAKERY",
  tagline: "Freshly Baked Everyday",
  address: null,
  phone: null,
  receiptHeader: "GANZU BAKERY — Freshly Baked Everyday",
  receiptFooter: "Terima kasih telah berbelanja di GANZU BAKERY!",
  taxEnabled: false,
  taxRate: 11,
  cashierMaxDiscountPercent: 20,
  cashierMaxDiscountAmount: 50_000,
  updatedAt: null,
};

export async function getStoreSetting(): Promise<StoreSettingDTO> {
  const db = requireBakeryPrisma("pengaturan toko");
  const row = await db.storeSetting.findUnique({
    where: { id: STORE_SETTING_ID },
  });

  if (!row) {
    return defaultStoreSetting;
  }

  return {
    id: row.id,
    storeName: row.storeName,
    tagline: row.tagline,
    address: row.address,
    phone: row.phone,
    receiptHeader: row.receiptHeader,
    receiptFooter: row.receiptFooter,
    taxEnabled: row.taxEnabled,
    taxRate: Number(row.taxRate),
    cashierMaxDiscountPercent: Number(row.cashierMaxDiscountPercent),
    cashierMaxDiscountAmount: Number(row.cashierMaxDiscountAmount),
    updatedAt: row.updatedAt,
  };
}

export async function updateStoreSetting(
  input: UpdateStoreSettingInput,
  actorId: string,
): Promise<StoreSettingDTO> {
  const db = requireBakeryPrisma("pengaturan identitas toko");

  const updated = await db.$transaction(async (tx) => {
    const existing = await tx.storeSetting.findUnique({
      where: { id: STORE_SETTING_ID },
    });

    const nextStoreName =
      input.storeName ?? existing?.storeName ?? defaultStoreSetting.storeName;
    const nextTagline =
      input.tagline !== undefined
        ? input.tagline
        : (existing?.tagline ?? defaultStoreSetting.tagline);
    const nextAddress =
      input.address !== undefined
        ? input.address
        : (existing?.address ?? defaultStoreSetting.address);
    const nextPhone =
      input.phone !== undefined
        ? input.phone
        : (existing?.phone ?? defaultStoreSetting.phone);
    const nextReceiptHeader =
      input.receiptHeader !== undefined
        ? input.receiptHeader
        : (existing?.receiptHeader ?? defaultStoreSetting.receiptHeader);
    const nextReceiptFooter =
      input.receiptFooter !== undefined
        ? input.receiptFooter
        : (existing?.receiptFooter ?? defaultStoreSetting.receiptFooter);
    const nextTaxEnabled =
      input.taxEnabled !== undefined
        ? input.taxEnabled
        : (existing?.taxEnabled ?? defaultStoreSetting.taxEnabled);
    const nextTaxRate =
      input.taxRate !== undefined
        ? input.taxRate
        : existing
          ? Number(existing.taxRate)
          : defaultStoreSetting.taxRate;
    const nextCashierMaxDiscountPercent =
      input.cashierMaxDiscountPercent !== undefined
        ? input.cashierMaxDiscountPercent
        : existing
          ? Number(existing.cashierMaxDiscountPercent)
          : defaultStoreSetting.cashierMaxDiscountPercent;
    const nextCashierMaxDiscountAmount =
      input.cashierMaxDiscountAmount !== undefined
        ? input.cashierMaxDiscountAmount
        : existing
          ? Number(existing.cashierMaxDiscountAmount)
          : defaultStoreSetting.cashierMaxDiscountAmount;

    const setting = await tx.storeSetting.upsert({
      where: { id: STORE_SETTING_ID },
      update: {
        storeName: nextStoreName,
        tagline: nextTagline,
        address: nextAddress,
        phone: nextPhone,
        receiptHeader: nextReceiptHeader,
        receiptFooter: nextReceiptFooter,
        taxEnabled: nextTaxEnabled,
        taxRate: nextTaxRate,
        cashierMaxDiscountPercent: nextCashierMaxDiscountPercent,
        cashierMaxDiscountAmount: nextCashierMaxDiscountAmount,
      },
      create: {
        id: STORE_SETTING_ID,
        storeName: nextStoreName,
        tagline: nextTagline,
        address: nextAddress,
        phone: nextPhone,
        receiptHeader: nextReceiptHeader,
        receiptFooter: nextReceiptFooter,
        taxEnabled: nextTaxEnabled,
        taxRate: nextTaxRate,
        cashierMaxDiscountPercent: nextCashierMaxDiscountPercent,
        cashierMaxDiscountAmount: nextCashierMaxDiscountAmount,
      },
    });

    const prevTaxEnabled = existing?.taxEnabled ?? defaultStoreSetting.taxEnabled;
    const prevTaxRate = existing
      ? Number(existing.taxRate)
      : defaultStoreSetting.taxRate;
    const prevMaxPct = existing
      ? Number(existing.cashierMaxDiscountPercent)
      : defaultStoreSetting.cashierMaxDiscountPercent;
    const prevMaxAmt = existing
      ? Number(existing.cashierMaxDiscountAmount)
      : defaultStoreSetting.cashierMaxDiscountAmount;

    const ppnChanged =
      !existing ||
      prevTaxEnabled !== setting.taxEnabled ||
      prevTaxRate !== Number(setting.taxRate);
    const discountLimitChanged =
      !existing ||
      prevMaxPct !== Number(setting.cashierMaxDiscountPercent) ||
      prevMaxAmt !== Number(setting.cashierMaxDiscountAmount);

    const detailParts: string[] = [];
    if (ppnChanged) {
      const ppnSummary = `PPN ${setting.taxEnabled ? "AKTIF" : "NONAKTIF"} (${Number(setting.taxRate)}%)`;
      detailParts.push(
        existing
          ? `${ppnSummary} [sebelumnya: ${prevTaxEnabled ? "AKTIF" : "NONAKTIF"} (${prevTaxRate}%)]`
          : ppnSummary,
      );
    }
    if (discountLimitChanged) {
      const limitSummary = `Batas diskon kasir maks ${Number(setting.cashierMaxDiscountPercent)}% / Rp ${Number(setting.cashierMaxDiscountAmount).toLocaleString("id-ID")}`;
      detailParts.push(
        existing
          ? `${limitSummary} [sebelumnya: ${prevMaxPct}% / Rp ${prevMaxAmt.toLocaleString("id-ID")}]`
          : limitSummary,
      );
    }

    const description =
      detailParts.length > 0
        ? `Memperbarui pengaturan toko (${setting.storeName}): ${detailParts.join("; ")}`
        : `Memperbarui identitas toko & struk (${setting.storeName})`;

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "UPDATE_STORE_SETTING",
        entity: "store_setting",
        entityId: setting.id,
        description,
      },
    });

    return setting;
  });

  return {
    id: updated.id,
    storeName: updated.storeName,
    tagline: updated.tagline,
    address: updated.address,
    phone: updated.phone,
    receiptHeader: updated.receiptHeader,
    receiptFooter: updated.receiptFooter,
    taxEnabled: updated.taxEnabled,
    taxRate: Number(updated.taxRate),
    cashierMaxDiscountPercent: Number(updated.cashierMaxDiscountPercent),
    cashierMaxDiscountAmount: Number(updated.cashierMaxDiscountAmount),
    updatedAt: updated.updatedAt,
  };
}
