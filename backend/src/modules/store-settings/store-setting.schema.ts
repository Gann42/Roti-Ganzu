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
    .default("GANZU BAKERY"),
  tagline: optionalTrimmed(120, "Tagline toko"),
  address: optionalTrimmed(300, "Alamat toko"),
  phone: optionalPhoneSchema,
  receiptHeader: optionalTrimmed(300, "Header struk"),
  receiptFooter: optionalTrimmed(300, "Footer struk"),
});

export type UpdateStoreSettingInput = z.infer<typeof updateStoreSettingSchema>;
