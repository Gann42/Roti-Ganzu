import { z } from "zod";

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

export const reportPresetSchema = z.enum(
  ["today", "yesterday", "7d", "30d", "this_month", "custom"],
  {
    message:
      "Preset periode harus today, yesterday, 7d, 30d, this_month, atau custom",
  },
);

export const reportExportTypeSchema = z.enum(
  ["summary", "transactions", "products"],
  {
    message: "Jenis ekspor CSV harus summary, transactions, atau products",
  },
);

export const bakerySalesReportQuerySchema = z.object({
  preset: reportPresetSchema.default("30d"),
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
  paymentMethod: z.enum(["CASH", "TRANSFER", "QRIS", "DEBIT"]).optional(),
});

export const bakeryExportCsvQuerySchema = bakerySalesReportQuerySchema.extend({
  type: reportExportTypeSchema.default("transactions"),
});

export const bakeryProductionCostingQuerySchema = z.object({
  preset: reportPresetSchema.default("30d"),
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
  productId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export type BakerySalesReportQuery = z.infer<
  typeof bakerySalesReportQuerySchema
>;
export type BakeryExportCsvQuery = z.infer<typeof bakeryExportCsvQuerySchema>;
export type BakeryProductionCostingQuery = z.infer<
  typeof bakeryProductionCostingQuerySchema
>;
export type ReportExportType = z.infer<typeof reportExportTypeSchema>;
