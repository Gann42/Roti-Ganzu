import { z } from "zod";

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

const optionalTrimmedString = (max: number) =>
  z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      if (typeof val === "string") {
        const trimmed = val.trim();
        return trimmed.length === 0 ? null : trimmed;
      }
      return val;
    },
    z
      .string()
      .max(max, `Teks maksimal ${max} karakter.`)
      .nullable()
      .optional(),
  );

export const previewProductionQuerySchema = z.object({
  productId: z.string().trim().min(1, "Produk jadi wajib dipilih."),
  batchCount: z.coerce
    .number()
    .int("Jumlah batch harus berupa bilangan bulat.")
    .min(1, "Jumlah batch minimal 1.")
    .max(10_000, "Jumlah batch maksimal 10.000.")
    .optional(),
  targetQuantity: z.coerce
    .number()
    .int("Jumlah produksi harus berupa bilangan bulat.")
    .min(1, "Jumlah produksi minimal 1.")
    .max(1_000_000, "Jumlah produksi terlalu besar.")
    .optional(),
});

export const createProductionSchema = z
  .object({
    productId: z.string().trim().min(1, "Produk jadi wajib dipilih."),
    batchCount: z.coerce
      .number()
      .int("Jumlah batch harus berupa bilangan bulat.")
      .min(1, "Jumlah batch minimal 1.")
      .max(10_000, "Jumlah batch maksimal 10.000.")
      .optional(),
    targetQuantity: z.coerce
      .number()
      .int("Jumlah produksi harus berupa bilangan bulat.")
      .min(1, "Jumlah produksi minimal 1.")
      .max(1_000_000, "Jumlah produksi terlalu besar.")
      .optional(),
    addToFinishedStock: z.boolean().optional().default(true),
    idempotencyKey: optionalTrimmedString(120),
    producedAt: optionalTrimmedString(40),
    notes: optionalTrimmedString(1000),
  })
  .superRefine((data, ctx) => {
    if (data.batchCount === undefined && data.targetQuantity === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["batchCount"],
        message: "Masukkan jumlah batch atau jumlah produk yang akan diproduksi.",
      });
    }
  });

export const listProductionsQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  productId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  recipeId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  startDate: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || dateOnlyPattern.test(v), {
      message: "Format startDate harus YYYY-MM-DD.",
    })
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  endDate: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || dateOnlyPattern.test(v), {
      message: "Format endDate harus YYYY-MM-DD.",
    })
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export type PreviewProductionQuery = z.infer<
  typeof previewProductionQuerySchema
>;
export type CreateProductionInput = z.infer<typeof createProductionSchema>;
export type ListProductionsQuery = z.infer<typeof listProductionsQuerySchema>;
