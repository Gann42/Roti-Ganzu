import { z } from "zod";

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

export const recipeItemInputSchema = z.object({
  ingredientId: z.string().trim().min(1, "Bahan baku wajib dipilih."),
  quantity: z.coerce
    .number()
    .int("Kuantitas bahan baku harus berupa bilangan bulat.")
    .positive("Kuantitas bahan baku wajib lebih dari 0."),
  unit: optionalTrimmedString(30),
  notes: optionalTrimmedString(500),
});

function validateUniqueIngredients(
  items: Array<{ ingredientId: string }>,
  ctx: z.RefinementCtx,
) {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (seen.has(item.ingredientId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["items", index, "ingredientId"],
        message: "Bahan baku yang sama tidak boleh diduplikasi dalam satu resep.",
      });
    }
    seen.add(item.ingredientId);
  });
}

export const createRecipeSchema = z
  .object({
    productId: z.string().trim().min(1, "Produk jadi wajib dipilih."),
    name: z
      .string()
      .trim()
      .min(2, "Nama resep minimal 2 karakter.")
      .max(150, "Nama resep maksimal 150 karakter."),
    yieldQuantity: z.coerce
      .number()
      .int("Hasil per batch harus berupa bilangan bulat.")
      .positive("Hasil per batch minimal 1.")
      .default(1),
    notes: optionalTrimmedString(1000),
    isActive: z.boolean().optional().default(true),
    items: z
      .array(recipeItemInputSchema)
      .min(1, "Resep wajib memiliki minimal 1 bahan baku.")
      .max(100, "Maksimal 100 bahan baku per resep."),
  })
  .superRefine((data, ctx) => {
    validateUniqueIngredients(data.items, ctx);
  });

export const updateRecipeSchema = z
  .object({
    productId: z.string().trim().min(1).optional(),
    name: z
      .string()
      .trim()
      .min(2, "Nama resep minimal 2 karakter.")
      .max(150, "Nama resep maksimal 150 karakter."),
    yieldQuantity: z.coerce
      .number()
      .int("Hasil per batch harus berupa bilangan bulat.")
      .positive("Hasil per batch minimal 1."),
    notes: optionalTrimmedString(1000),
    isActive: z.boolean().optional(),
    items: z
      .array(recipeItemInputSchema)
      .min(1, "Resep wajib memiliki minimal 1 bahan baku.")
      .max(100, "Maksimal 100 bahan baku per resep."),
  })
  .superRefine((data, ctx) => {
    validateUniqueIngredients(data.items, ctx);
  });

export const updateRecipeStatusSchema = z.object({
  isActive: z.boolean(),
});

export const listRecipesQuerySchema = z.object({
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
  isActive: z
    .enum(["", "true", "false"])
    .optional()
    .transform((v) => (v === "true" ? true : v === "false" ? false : undefined)),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

export type RecipeItemInput = z.infer<typeof recipeItemInputSchema>;
export type CreateRecipeInput = z.infer<typeof createRecipeSchema>;
export type UpdateRecipeInput = z.infer<typeof updateRecipeSchema>;
export type UpdateRecipeStatusInput = z.infer<typeof updateRecipeStatusSchema>;
export type ListRecipesQuery = z.infer<typeof listRecipesQuerySchema>;
