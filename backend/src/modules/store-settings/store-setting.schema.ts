import { z } from "zod";

const optionalTrimmed = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null));

const optionalPhoneSchema = z
  .string()
  .trim()
  .max(30, "Nomor telepon maksimal 30 karakter")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) => val === null || /^[0-9+\-\s()]{6,30}$/.test(val),
    "Format nomor telepon tidak valid (6–30 karakter angka, spasi, +, -, atau tanda kurung)",
  );

export const updateStoreSettingSchema = z.object({
  storeName: z
    .string()
    .trim()
    .min(2, "Nama toko minimal 2 karakter")
    .max(100, "Nama toko maksimal 100 karakter")
    .optional(),
  tagline: optionalTrimmed(120, "Tagline toko"),
  address: optionalTrimmed(300, "Alamat toko"),
  phone: optionalPhoneSchema,
  receiptHeader: optionalTrimmed(300, "Header struk"),
  receiptFooter: optionalTrimmed(300, "Footer struk"),
  taxEnabled: z
    .boolean({ message: "Status PPN harus berupa boolean aktif/nonaktif" })
    .optional(),
  taxRate: z.coerce
    .number({ message: "Persentase PPN harus berupa angka" })
    .finite("Persentase PPN tidak valid")
    .min(0, "Persentase PPN minimal 0%")
    .max(100, "Persentase PPN maksimal 100%")
    .transform((val) => Math.round(val * 100) / 100)
    .optional(),
  cashierMaxDiscountPercent: z.coerce
    .number({ message: "Batas persentase diskon kasir harus berupa angka" })
    .finite("Batas persentase diskon kasir tidak valid")
    .min(0, "Batas persentase diskon kasir minimal 0%")
    .max(100, "Batas persentase diskon kasir maksimal 100%")
    .transform((val) => Math.round(val * 100) / 100)
    .optional(),
  cashierMaxDiscountAmount: z.coerce
    .number({ message: "Batas nominal diskon kasir harus berupa angka" })
    .finite("Batas nominal diskon kasir tidak valid")
    .min(0, "Batas nominal diskon kasir minimal Rp 0")
    .max(999_999_999, "Batas nominal diskon kasir terlalu besar")
    .transform((val) => Math.round(val * 100) / 100)
    .optional(),
});

export type UpdateStoreSettingInput = z.infer<typeof updateStoreSettingSchema>;
