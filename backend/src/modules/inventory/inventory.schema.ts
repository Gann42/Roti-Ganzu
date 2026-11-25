import { z } from "zod";

export const stockMovementTypeSchema = z.enum(
  ["IN", "OUT", "ADJUSTMENT", "WASTE", "VOID_RETURN"],
  {
    message: "Jenis mutasi stok tidak valid",
  },
);

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

const optionalNotesSchema = z
  .string()
  .trim()
  .max(500, "Catatan maksimal 500 karakter")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const requiredReasonSchema = (label: string) =>
  z
    .string()
    .trim()
    .min(3, `${label} wajib diisi minimal 3 karakter`)
    .max(500, `${label} maksimal 500 karakter`);

export const listInventoryProductsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  categoryId: z.string().trim().min(1).max(64).optional(),
  alertOnly: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .default(false),
  stockStatus: z.enum(["all", "healthy", "low", "out"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export const listMovementsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  productId: z.string().trim().min(1).max(64).optional(),
  type: stockMovementTypeSchema.optional(),
  startDate: z
    .string()
    .trim()
    .regex(dateOnlyPattern, "Format tanggal mulai harus YYYY-MM-DD")
    .optional(),
  endDate: z
    .string()
    .trim()
    .regex(dateOnlyPattern, "Format tanggal akhir harus YYYY-MM-DD")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(15),
});

export const stockInSchema = z.object({
  productId: z.string().trim().min(1, "Produk wajib dipilih"),
  supplierId: z
    .string()
    .trim()
    .max(64)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null)),
  quantity: z.coerce
    .number({ message: "Jumlah stok masuk harus berupa angka bulat" })
    .int("Jumlah stok masuk harus berupa bilangan bulat")
    .positive("Jumlah stok masuk harus lebih dari 0")
    .max(999_999, "Jumlah stok masuk terlalu besar"),
  unitCost: z.coerce
    .number({ message: "Harga beli satuan harus berupa angka" })
    .min(0, "Harga beli satuan tidak boleh negatif")
    .max(999_999_999, "Harga beli satuan terlalu besar")
    .optional()
    .nullable(),
  notes: optionalNotesSchema,
});

export const stockOutSchema = z.object({
  productId: z.string().trim().min(1, "Produk wajib dipilih"),
  quantity: z.coerce
    .number({ message: "Jumlah stok keluar harus berupa angka bulat" })
    .int("Jumlah stok keluar harus berupa bilangan bulat")
    .positive("Jumlah stok keluar harus lebih dari 0")
    .max(999_999, "Jumlah stok keluar terlalu besar"),
  notes: requiredReasonSchema("Alasan pengeluaran stok"),
});

export const stockAdjustmentSchema = z.object({
  productId: z.string().trim().min(1, "Produk wajib dipilih"),
  newStock: z.coerce
    .number({ message: "Jumlah stok baru harus berupa angka bulat" })
    .int("Jumlah stok baru harus berupa bilangan bulat")
    .min(0, "Stok produk tidak boleh negatif")
    .max(999_999, "Stok produk terlalu besar"),
  notes: requiredReasonSchema("Alasan penyesuaian stok"),
});

export const stockWasteSchema = z.object({
  productId: z.string().trim().min(1, "Produk wajib dipilih"),
  quantity: z.coerce
    .number({ message: "Jumlah produk waste harus berupa angka bulat" })
    .int("Jumlah produk waste harus berupa bilangan bulat")
    .positive("Jumlah produk waste harus lebih dari 0")
    .max(999_999, "Jumlah produk waste terlalu besar"),
  notes: requiredReasonSchema("Alasan waste / kedaluwarsa"),
});

export const updateMinStockSchema = z.object({
  minStock: z.coerce
    .number({ message: "Batas minimum stok harus berupa angka bulat" })
    .int("Batas minimum stok harus berupa bilangan bulat")
    .min(0, "Batas minimum stok tidak boleh negatif")
    .max(999_999, "Batas minimum stok terlalu besar"),
});

export type StockMovementTypeValue = z.infer<typeof stockMovementTypeSchema>;
export type ListInventoryProductsQuery = z.infer<
  typeof listInventoryProductsQuerySchema
>;
export type ListMovementsQuery = z.infer<typeof listMovementsQuerySchema>;
export type StockInInput = z.infer<typeof stockInSchema>;
export type StockOutInput = z.infer<typeof stockOutSchema>;
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;
export type StockWasteInput = z.infer<typeof stockWasteSchema>;
export type UpdateMinStockInput = z.infer<typeof updateMinStockSchema>;
