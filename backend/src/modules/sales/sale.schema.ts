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

export const createSaleItemSchema = z.object({
  productId: z.string().trim().min(1, "Produk wajib dipilih"),
  quantity: z.coerce
    .number({ message: "Jumlah produk harus berupa bilangan bulat" })
    .int("Jumlah produk harus berupa bilangan bulat")
    .positive("Jumlah produk minimal 1")
    .max(99_999, "Jumlah produk terlalu besar"),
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
  discount: z.coerce
    .number({ message: "Diskon harus berupa angka" })
    .min(0, "Diskon tidak boleh negatif")
    .max(999_999_999, "Diskon terlalu besar")
    .default(0),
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

export type PaymentMethodValue = z.infer<typeof paymentMethodSchema>;
export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type ListSalesQuery = z.infer<typeof listSalesQuerySchema>;
export type DashboardSummaryQuery = z.infer<typeof dashboardSummaryQuerySchema>;
