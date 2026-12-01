import { z } from "zod";

const optionalTrimmedString = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max} karakter`)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null));

const optionalBarcodeSchema = z
  .string()
  .trim()
  .max(64, "Barcode maksimal 64 karakter")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) => val === null || val.length >= 3,
    "Barcode minimal 3 karakter jika diisi",
  );

const optionalImageUrlSchema = z
  .string()
  .trim()
  .max(500, "URL gambar terlalu panjang")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) =>
      val === null ||
      ((val.startsWith("/uploads/products/") ||
        val.startsWith("/products/")) &&
        !val.includes("..")) ||
      /^https?:\/\/.+/i.test(val),
    "URL gambar harus berupa aset /products/..., hasil unggahan /uploads/products/..., atau URL http(s) yang valid",
  );

export const stockFilterSchema = z.enum(["all", "available", "low", "out"]);

export const productTypeSchema = z.enum(["FINISHED_GOOD", "RAW_MATERIAL"], {
  message: "Tipe produk harus FINISHED_GOOD atau RAW_MATERIAL",
});

export const productDiscountTypeSchema = z.enum(["NONE", "PERCENTAGE", "FIXED"], {
  message: "Jenis diskon harus NONE, PERCENTAGE, atau FIXED",
});

export const listProductsQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  categoryId: z.string().trim().min(1).max(64).optional(),
  supplierId: z.string().trim().min(1).max(64).optional(),
  productType: productTypeSchema.optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  stockStatus: stockFilterSchema.default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

const productFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama produk minimal 2 karakter")
    .max(150, "Nama produk maksimal 150 karakter"),
  sku: z
    .string()
    .trim()
    .min(2, "SKU produk minimal 2 karakter")
    .max(50, "SKU produk maksimal 50 karakter")
    .regex(
      /^[A-Za-z0-9\-_.]+$/,
      "SKU hanya boleh berisi huruf, angka, tanda hubung (-), garis bawah (_), atau titik (.)",
    )
    .transform((val) => val.toUpperCase()),
  barcode: optionalBarcodeSchema,
  productType: productTypeSchema.default("FINISHED_GOOD"),
  categoryId: z.string().trim().min(1, "Kategori produk wajib dipilih"),
  supplierId: optionalTrimmedString(64, "Supplier"),
  description: optionalTrimmedString(1000, "Deskripsi produk"),
  unit: z
    .string()
    .trim()
    .min(1, "Satuan produk wajib diisi")
    .max(30, "Satuan produk maksimal 30 karakter")
    .default("pcs"),
  costPrice: z.coerce
    .number({ message: "Harga pokok / modal harus berupa angka" })
    .min(0, "Harga pokok tidak boleh negatif")
    .max(999_999_999, "Harga pokok terlalu besar"),
  sellingPrice: z.coerce
    .number({ message: "Harga jual harus berupa angka" })
    .min(0, "Harga jual tidak boleh negatif")
    .max(999_999_999, "Harga jual terlalu besar"),
  discountEnabled: z.boolean().default(false),
  discountType: productDiscountTypeSchema.default("NONE"),
  discountValue: z.coerce
    .number({ message: "Nilai diskon harus berupa angka" })
    .finite("Nilai diskon tidak valid")
    .min(0, "Diskon tidak boleh negatif")
    .max(999_999_999, "Nilai diskon terlalu besar")
    .default(0),
  stock: z.coerce
    .number({ message: "Stok produk harus berupa angka bulat" })
    .int("Stok produk harus berupa bilangan bulat")
    .min(0, "Stok produk tidak boleh negatif")
    .max(999_999, "Stok produk terlalu besar")
    .default(0),
  minStock: z.coerce
    .number({ message: "Batas minimum stok harus berupa angka bulat" })
    .int("Batas minimum stok harus berupa bilangan bulat")
    .min(0, "Batas minimum stok tidak boleh negatif")
    .max(999_999, "Batas minimum stok terlalu besar")
    .default(5),
  imageUrl: optionalImageUrlSchema,
  isActive: z.boolean().default(true),
});

function validateProductBusinessRules(
  data: {
    productType: "FINISHED_GOOD" | "RAW_MATERIAL";
    sellingPrice: number;
    discountEnabled: boolean;
    discountType: "NONE" | "PERCENTAGE" | "FIXED";
    discountValue: number;
  },
  ctx: z.RefinementCtx,
) {
  if (data.productType === "FINISHED_GOOD" && data.sellingPrice <= 0) {
    ctx.addIssue({
      code: "custom",
      path: ["sellingPrice"],
      message: "Harga jual produk jadi harus lebih dari 0",
    });
  }

  if (
    data.productType === "RAW_MATERIAL" &&
    (data.discountEnabled || data.discountValue > 0)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["discountEnabled"],
      message: "Produk RAW_MATERIAL tidak boleh memiliki diskon penjualan POS",
    });
    return;
  }

  if (data.discountEnabled) {
    if (data.discountType === "NONE") {
      ctx.addIssue({
        code: "custom",
        path: ["discountType"],
        message: "Pilih jenis diskon Persentase (%) atau Nominal (Rp)",
      });
    }
    if (data.discountValue <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["discountValue"],
        message: "Nilai diskon harus lebih dari 0 saat diskon diaktifkan",
      });
    }
  }

  if (data.discountType === "PERCENTAGE" && data.discountValue > 100) {
    ctx.addIssue({
      code: "custom",
      path: ["discountValue"],
      message: "Persentase diskon maksimal 100%",
    });
  }

  if (data.discountType === "FIXED" && data.discountValue > data.sellingPrice) {
    ctx.addIssue({
      code: "custom",
      path: ["discountValue"],
      message: "Nominal diskon tidak boleh melebihi harga normal",
    });
  }
}

export const createProductSchema = productFieldsSchema.superRefine(
  validateProductBusinessRules,
);

export const updateProductSchema = productFieldsSchema
  .extend({
    isActive: z.boolean().optional(),
  })
  .superRefine(validateProductBusinessRules);

export const updateProductStatusSchema = z.object({
  isActive: z.boolean({
    message: "Status ketersediaan produk harus berupa boolean",
  }),
});

export const uploadProductImageSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, "Nama file wajib diisi")
    .max(200, "Nama file terlalu panjang"),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"], {
    message: "Format gambar harus JPG, PNG, atau WEBP",
  }),
  dataBase64: z
    .string()
    .trim()
    .min(16, "Data gambar tidak valid")
    .max(3_200_000, "Ukuran gambar maksimal 2 MB"),
});

export type ProductTypeValue = z.infer<typeof productTypeSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type UpdateProductStatusInput = z.infer<
  typeof updateProductStatusSchema
>;
export type UploadProductImageInput = z.infer<typeof uploadProductImageSchema>;
