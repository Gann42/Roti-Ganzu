import { z } from "zod";

const firstQueryValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

export const checkInSchema = z.object({
  overrideEarlyCheckIn: z.boolean().optional().default(false),
  notes: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional(),
});

export const addChargeItemSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, "Deskripsi biaya wajib diisi.")
    .max(150, "Deskripsi biaya maksimal 150 karakter."),
  quantity: z
    .number()
    .int("Kuantitas harus bilangan bulat.")
    .min(1, "Kuantitas minimal 1.")
    .max(32_767, "Kuantitas terlalu besar."),
  unitPrice: z
    .number()
    .min(0, "Harga satuan tidak boleh negatif.")
    .max(9_999_999_999.99, "Harga satuan terlalu besar."),
});

export const addAdditionalChargesSchema = z.object({
  additionalCharges: z
    .array(addChargeItemSchema)
    .min(1, "Minimal satu biaya tambahan wajib diisi.")
    .max(50, "Maksimal 50 biaya tambahan per request."),
  notes: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional(),
});

export const checkOutSchema = z.object({
  additionalCharges: z
    .array(addChargeItemSchema)
    .max(50, "Maksimal 50 biaya tambahan per request.")
    .optional()
    .default([]),
  roomStatusAfter: z
    .enum(["CLEANING", "AVAILABLE"])
    .optional()
    .default("CLEANING"),
  overrideUnpaid: z.boolean().optional().default(false),
  notes: z.string().trim().max(500, "Catatan maksimal 500 karakter.").optional(),
});

export const listCheckInQuerySchema = z.object({
  q: z.preprocess(
    firstQueryValue,
    z.string().trim().max(100, "Kata kunci terlalu panjang.").optional(),
  ),
  date: z.preprocess(
    firstQueryValue,
    z
      .string()
      .trim()
      .refine((val) => !val || !Number.isNaN(new Date(val).getTime()), {
        message: "Format tanggal tidak valid.",
      })
      .optional(),
  ),
  page: z.preprocess(
    (value) => {
      if (value === undefined || value === "") return 1;
      return Number(firstQueryValue(value));
    },
    z.number().int("Halaman harus bilangan bulat.").min(1, "Halaman minimal 1."),
  ),
  pageSize: z.preprocess(
    (value) => {
      if (value === undefined || value === "") return 10;
      return Number(firstQueryValue(value));
    },
    z
      .number()
      .int("Ukuran halaman harus bilangan bulat.")
      .min(1, "Ukuran halaman minimal 1.")
      .max(100, "Ukuran halaman maksimal 100."),
  ),
});

export const listCheckOutQuerySchema = z.object({
  q: z.preprocess(
    firstQueryValue,
    z.string().trim().max(100, "Kata kunci terlalu panjang.").optional(),
  ),
  date: z.preprocess(
    firstQueryValue,
    z
      .string()
      .trim()
      .refine((val) => !val || !Number.isNaN(new Date(val).getTime()), {
        message: "Format tanggal tidak valid.",
      })
      .optional(),
  ),
  page: z.preprocess(
    (value) => {
      if (value === undefined || value === "") return 1;
      return Number(firstQueryValue(value));
    },
    z.number().int("Halaman harus bilangan bulat.").min(1, "Halaman minimal 1."),
  ),
  pageSize: z.preprocess(
    (value) => {
      if (value === undefined || value === "") return 10;
      return Number(firstQueryValue(value));
    },
    z
      .number()
      .int("Ukuran halaman harus bilangan bulat.")
      .min(1, "Ukuran halaman minimal 1.")
      .max(100, "Ukuran halaman maksimal 100."),
  ),
});

export type CheckInInput = z.infer<typeof checkInSchema>;
export type AddAdditionalChargesInput = z.infer<
  typeof addAdditionalChargesSchema
>;
export type CheckOutInput = z.infer<typeof checkOutSchema>;
export type ListCheckInQuery = z.infer<typeof listCheckInQuerySchema>;
export type ListCheckOutQuery = z.infer<typeof listCheckOutQuerySchema>;
