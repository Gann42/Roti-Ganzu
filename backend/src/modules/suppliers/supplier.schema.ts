import { z } from "zod";

const optionalTrimmedString = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null));

const optionalEmailSchema = z
  .string()
  .trim()
  .max(255, "Email maksimal 255 karakter")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val.toLowerCase() : null))
  .refine(
    (val) => val === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
    "Format email supplier tidak valid",
  );

export const listSuppliersQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export const createSupplierSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama supplier minimal 2 karakter")
    .max(150, "Nama supplier maksimal 150 karakter"),
  contactPerson: optionalTrimmedString(100, "Nama kontak"),
  phone: z
    .string()
    .trim()
    .min(6, "Nomor telepon minimal 6 karakter")
    .max(30, "Nomor telepon maksimal 30 karakter")
    .regex(
      /^[0-9+\-\s()]+$/,
      "Nomor telepon hanya boleh berisi angka, spasi, +, -, atau tanda kurung",
    ),
  email: optionalEmailSchema,
  address: optionalTrimmedString(500, "Alamat"),
  notes: optionalTrimmedString(1000, "Catatan"),
  isActive: z.boolean().default(true),
});

export const updateSupplierSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama supplier minimal 2 karakter")
    .max(150, "Nama supplier maksimal 150 karakter"),
  contactPerson: optionalTrimmedString(100, "Nama kontak"),
  phone: z
    .string()
    .trim()
    .min(6, "Nomor telepon minimal 6 karakter")
    .max(30, "Nomor telepon maksimal 30 karakter")
    .regex(
      /^[0-9+\-\s()]+$/,
      "Nomor telepon hanya boleh berisi angka, spasi, +, -, atau tanda kurung",
    ),
  email: optionalEmailSchema,
  address: optionalTrimmedString(500, "Alamat"),
  notes: optionalTrimmedString(1000, "Catatan"),
  isActive: z.boolean().optional(),
});

export const updateSupplierStatusSchema = z.object({
  isActive: z.boolean({
    message: "Status aktif supplier harus berupa boolean",
  }),
});

export type ListSuppliersQuery = z.infer<typeof listSuppliersQuerySchema>;
export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
export type UpdateSupplierStatusInput = z.infer<
  typeof updateSupplierStatusSchema
>;
