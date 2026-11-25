import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";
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
  taxRate: number;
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
  taxRate: 0,
  updatedAt: null,
};

export async function getStoreSetting(): Promise<StoreSettingDTO> {
  if (!isBakeryDatabaseConfigured()) {
    return defaultStoreSetting;
  }

  const db = getBakeryPrisma();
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
    taxRate: Number(row.taxRate),
    updatedAt: row.updatedAt,
  };
}

export async function updateStoreSetting(
  input: UpdateStoreSettingInput,
  actorId: string,
): Promise<StoreSettingDTO> {
  const db = requireBakeryPrisma("pengaturan identitas toko");

  const updated = await db.$transaction(async (tx) => {
    const setting = await tx.storeSetting.upsert({
      where: { id: STORE_SETTING_ID },
      update: {
        storeName: input.storeName,
        tagline: input.tagline,
        address: input.address,
        phone: input.phone,
        receiptHeader: input.receiptHeader,
        receiptFooter: input.receiptFooter,
      },
      create: {
        id: STORE_SETTING_ID,
        storeName: input.storeName,
        tagline: input.tagline,
        address: input.address,
        phone: input.phone,
        receiptHeader: input.receiptHeader,
        receiptFooter: input.receiptFooter,
        taxRate: 0,
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "UPDATE_STORE_SETTING",
        entity: "store_setting",
        entityId: setting.id,
        description: `Memperbarui identitas toko & struk (${setting.storeName})`,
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
    taxRate: Number(updated.taxRate),
    updatedAt: updated.updatedAt,
  };
}
