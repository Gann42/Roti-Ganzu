import { z } from "zod";

export const paymentMethodSchema = z.enum(
  ["CASH", "TRANSFER", "QRIS", "DEBIT"],
  {
    message: "Metode pembayaran harus CASH, TRANSFER, QRIS, atau DEBIT",
  },
);

export const saleStatusSchema = z.enum(["COMPLETED", "VOIDED"], {
  message: "Status transaksi tidak valid",
});

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

const optionalTrimmed = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null));

export const discountTypeSchema = z.enum(["NONE", "PERCENTAGE", "FIXED"], {
  message: "Jenis diskon harus NONE, PERCENTAGE, atau FIXED",
});

export const createSaleItemSchema = z.object({
  productId: z.string().trim().min(1, "Produk wajib dipilih"),
  quantity: z.coerce
    .number({ message: "Jumlah produk harus berupa bilangan bulat" })
    .int("Jumlah produk harus berupa bilangan bulat")
    .positive("Jumlah produk minimal 1")
    .max(99_999, "Jumlah produk terlalu besar"),
  // Opsional dari frontend untuk validasi kecocokan snapshot harga/diskon master produk (ditolak bila dimanipulasi).
  unitPrice: z.coerce
    .number({ message: "Harga satuan tidak valid" })
    .finite("Harga satuan tidak valid")
    .min(0, "Harga satuan tidak boleh negatif")
    .max(999_999_999, "Harga satuan terlalu besar")
    .optional(),
  discountedPrice: z.coerce
    .number({ message: "Harga setelah diskon tidak valid" })
    .finite("Harga setelah diskon tidak valid")
    .min(0, "Harga setelah diskon tidak boleh negatif")
    .max(999_999_999, "Harga setelah diskon terlalu besar")
    .optional(),
  discountType: discountTypeSchema.optional(),
  discountValue: z.coerce
    .number({ message: "Nilai diskon item harus berupa angka" })
    .finite("Nilai diskon item tidak valid")
    .min(0, "Diskon item tidak boleh negatif")
    .max(999_999_999, "Diskon item terlalu besar")
    .optional(),
});

export const createSaleSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Idempotency key minimal 8 karakter")
    .max(128, "Idempotency key maksimal 128 karakter")
    .optional(),
  items: z
    .array(createSaleItemSchema)
    .min(1, "Keranjang belanja tidak boleh kosong")
    .max(100, "Maksimal 100 item per transaksi"),
  paymentMethod: paymentMethodSchema,
  paidAmount: z.coerce
    .number({ message: "Nominal pembayaran harus berupa angka" })
    .positive("Nominal pembayaran harus lebih dari 0")
    .max(999_999_999, "Nominal pembayaran terlalu besar"),
  paymentConfirmed: z.boolean().default(false),
  referenceNumber: optionalTrimmed(100, "Nomor referensi pembayaran"),
  globalDiscountType: discountTypeSchema.optional(),
  globalDiscountValue: z.coerce
    .number({ message: "Nilai diskon global harus berupa angka" })
    .finite("Nilai diskon global tidak valid")
    .min(0, "Diskon global tidak boleh negatif")
    .max(999_999_999, "Diskon global terlalu besar")
    .optional(),
  discount: z.coerce
    .number({ message: "Diskon harus berupa angka" })
    .finite("Diskon tidak valid")
    .min(0, "Diskon tidak boleh negatif")
    .max(999_999_999, "Diskon terlalu besar")
    .optional(),
  expectedTotal: z.coerce
    .number({ message: "Total transaksi tidak valid" })
    .finite("Total transaksi tidak valid")
    .min(0, "Total transaksi tidak boleh negatif")
    .max(999_999_999, "Total transaksi terlalu besar")
    .optional(),
  customerName: optionalTrimmed(100, "Nama pelanggan"),
  notes: optionalTrimmed(500, "Catatan transaksi"),
});

export const listSalesQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  paymentMethod: paymentMethodSchema.optional(),
  status: saleStatusSchema.optional(),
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
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export const dashboardSummaryQuerySchema = z.object({
  days: z.coerce.number().int().min(3).max(30).default(7),
});

export const midtransSnapItemSchema = z.object({
  id: z.string().trim().min(1, "ID item wajib diisi").max(100),
  name: z.string().trim().min(1, "Nama item wajib diisi").max(120),
  price: z.coerce
    .number({ message: "Harga item harus berupa angka" })
    .finite("Harga item tidak valid")
    .nonnegative("Harga item tidak boleh negatif")
    .max(999_999_999, "Harga item terlalu besar"),
  quantity: z.coerce
    .number({ message: "Jumlah item harus berupa bilangan bulat" })
    .int("Jumlah item harus berupa bilangan bulat")
    .positive("Jumlah item minimal 1")
    .max(99_999, "Jumlah item terlalu besar"),
});

export const createMidtransSnapSchema = z.object({
  grossAmount: z.coerce
    .number({ message: "Nominal pembayaran harus berupa angka" })
    .finite("Nominal pembayaran tidak valid")
    .positive("Nominal transaksi Midtrans harus lebih dari Rp 0")
    .max(999_999_999, "Nominal pembayaran terlalu besar"),
  discount: z.coerce
    .number({ message: "Diskon harus berupa angka" })
    .finite("Diskon tidak valid")
    .min(0, "Diskon tidak boleh negatif")
    .max(999_999_999, "Diskon terlalu besar")
    .default(0),
  customerName: optionalTrimmed(100, "Nama pelanggan"),
  items: z
    .array(midtransSnapItemSchema)
    .max(100, "Maksimal 100 item per transaksi")
    .optional(),
  orderId: z
    .string()
    .trim()
    .min(4, "Order ID minimal 4 karakter")
    .max(50, "Order ID maksimal 50 karakter")
    .regex(/^[A-Za-z0-9_-]+$/, "Format Order ID tidak valid")
    .optional(),
});

export type PaymentMethodValue = z.infer<typeof paymentMethodSchema>;
export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type ListSalesQuery = z.infer<typeof listSalesQuerySchema>;
export type DashboardSummaryQuery = z.infer<typeof dashboardSummaryQuerySchema>;
export type CreateMidtransSnapSchemaInput = z.infer<
  typeof createMidtransSnapSchema
>;
