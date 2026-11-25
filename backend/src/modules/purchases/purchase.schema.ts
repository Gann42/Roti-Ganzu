import { z } from "zod";

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

const optionalTrimmed = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null));

const optionalDateString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) =>
      val === null ||
      dateOnlyPattern.test(val) ||
      !Number.isNaN(Date.parse(val)),
    "Format tanggal tidak valid (gunakan YYYY-MM-DD atau ISO date)",
  );

export const purchaseStatusSchema = z.enum(
  ["DRAFT", "ORDERED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"],
  {
    message:
      "Status pembelian harus DRAFT, ORDERED, PARTIALLY_RECEIVED, RECEIVED, atau CANCELLED",
  },
);

export const purchaseInitialStatusSchema = z.enum(["DRAFT", "ORDERED"], {
  message: "Status awal pembelian hanya boleh DRAFT atau ORDERED",
});

export const purchasePaymentStatusSchema = z.enum(
  ["UNPAID", "PARTIALLY_PAID", "PAID"],
  {
    message: "Status pembayaran harus UNPAID, PARTIALLY_PAID, atau PAID",
  },
);

export const purchasePaymentMethodSchema = z.enum(
  ["CASH", "TRANSFER", "QRIS", "DEBIT"],
  {
    message: "Metode pembayaran harus CASH, TRANSFER, QRIS, atau DEBIT",
  },
);

export const purchaseItemInputSchema = z.object({
  productId: z.string().trim().min(1, "Produk wajib dipilih"),
  orderedQuantity: z.coerce
    .number({ message: "Kuantitas pembelian harus berupa bilangan bulat" })
    .int("Kuantitas pembelian harus berupa bilangan bulat")
    .positive("Kuantitas pembelian minimal 1")
    .max(999_999, "Kuantitas pembelian terlalu besar"),
  unitCost: z.coerce
    .number({ message: "Harga beli satuan harus berupa angka" })
    .min(0, "Harga beli satuan tidak boleh negatif")
    .max(999_999_999, "Harga beli satuan terlalu besar"),
  notes: optionalTrimmed(300, "Catatan item"),
});

export const createPurchaseSchema = z
  .object({
    idempotencyKey: z
      .string()
      .trim()
      .min(8, "Idempotency key minimal 8 karakter")
      .max(128, "Idempotency key maksimal 128 karakter")
      .optional(),
    supplierId: z.string().trim().min(1, "Supplier wajib dipilih"),
    status: purchaseInitialStatusSchema.default("DRAFT"),
    purchaseDate: optionalDateString,
    expectedDate: optionalDateString,
    notes: optionalTrimmed(1000, "Catatan pembelian"),
    items: z
      .array(purchaseItemInputSchema)
      .min(1, "Minimal 1 produk harus ditambahkan dalam pembelian")
      .max(100, "Maksimal 100 produk per transaksi pembelian"),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.items.length; i += 1) {
      const pid = data.items[i]!.productId;
      if (seen.has(pid)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", i, "productId"],
          message:
            "Produk duplikat dalam satu pembelian tidak diizinkan; gabungkan kuantitas pada baris yang sama",
        });
      }
      seen.add(pid);
    }
  });

export const updatePurchaseSchema = z
  .object({
    supplierId: z.string().trim().min(1, "Supplier wajib dipilih"),
    purchaseDate: optionalDateString,
    expectedDate: optionalDateString,
    notes: optionalTrimmed(1000, "Catatan pembelian"),
    items: z
      .array(purchaseItemInputSchema)
      .min(1, "Minimal 1 produk harus ada dalam pembelian")
      .max(100, "Maksimal 100 produk per transaksi pembelian"),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.items.length; i += 1) {
      const pid = data.items[i]!.productId;
      if (seen.has(pid)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", i, "productId"],
          message:
            "Produk duplikat dalam satu pembelian tidak diizinkan; gabungkan kuantitas pada baris yang sama",
        });
      }
      seen.add(pid);
    }
  });

export const updatePurchaseStatusSchema = z
  .object({
    status: z.enum(["ORDERED", "CANCELLED"], {
      message:
        "Perubahan status langsung hanya diperbolehkan ke ORDERED atau CANCELLED (penerimaan barang harus melalui endpoint penerimaan)",
    }),
    cancelReason: optionalTrimmed(500, "Alasan pembatalan"),
  })
  .superRefine((data, ctx) => {
    if (
      data.status === "CANCELLED" &&
      (!data.cancelReason || data.cancelReason.length < 3)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["cancelReason"],
        message: "Alasan pembatalan wajib diisi minimal 3 karakter",
      });
    }
  });

export const receivePurchaseItemSchema = z.object({
  purchaseItemId: z.string().trim().min(1, "Item pembelian wajib dipilih"),
  quantityReceived: z.coerce
    .number({ message: "Jumlah diterima harus berupa bilangan bulat" })
    .int("Jumlah diterima harus berupa bilangan bulat")
    .positive("Jumlah diterima minimal 1")
    .max(999_999, "Jumlah diterima terlalu besar"),
});

export const receivePurchaseSchema = z
  .object({
    idempotencyKey: z
      .string()
      .trim()
      .min(8, "Idempotency key minimal 8 karakter")
      .max(128, "Idempotency key maksimal 128 karakter")
      .optional(),
    receivedAt: optionalDateString,
    notes: optionalTrimmed(1000, "Catatan penerimaan"),
    items: z
      .array(receivePurchaseItemSchema)
      .min(1, "Minimal 1 item barang harus diisi jumlah diterimanya")
      .max(100, "Maksimal 100 item per penerimaan"),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    for (let i = 0; i < data.items.length; i += 1) {
      const id = data.items[i]!.purchaseItemId;
      if (seen.has(id)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", i, "purchaseItemId"],
          message: "Item pembelian duplikat pada satu penerimaan tidak diizinkan",
        });
      }
      seen.add(id);
    }
  });

export const recordPurchasePaymentSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(8, "Idempotency key minimal 8 karakter")
    .max(128, "Idempotency key maksimal 128 karakter")
    .optional(),
  amount: z.coerce
    .number({ message: "Nominal pembayaran harus berupa angka" })
    .positive("Nominal pembayaran harus lebih dari 0")
    .max(999_999_999, "Nominal pembayaran terlalu besar"),
  method: purchasePaymentMethodSchema,
  paidAt: optionalDateString,
  referenceNumber: optionalTrimmed(100, "Nomor referensi"),
  notes: optionalTrimmed(500, "Catatan pembayaran"),
});

export const listPurchasesQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  supplierId: z.string().trim().max(64).optional(),
  status: purchaseStatusSchema.optional(),
  paymentStatus: purchasePaymentStatusSchema.optional(),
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

export type PurchaseStatusValue = z.infer<typeof purchaseStatusSchema>;
export type PurchasePaymentStatusValue = z.infer<
  typeof purchasePaymentStatusSchema
>;
export type PurchasePaymentMethodValue = z.infer<
  typeof purchasePaymentMethodSchema
>;
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;
export type UpdatePurchaseInput = z.infer<typeof updatePurchaseSchema>;
export type UpdatePurchaseStatusInput = z.infer<
  typeof updatePurchaseStatusSchema
>;
export type ReceivePurchaseInput = z.infer<typeof receivePurchaseSchema>;
export type RecordPurchasePaymentInput = z.infer<
  typeof recordPurchasePaymentSchema
>;
export type ListPurchasesQuery = z.infer<typeof listPurchasesQuerySchema>;
