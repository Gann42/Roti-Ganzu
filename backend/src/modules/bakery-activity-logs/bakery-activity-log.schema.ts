import { z } from "zod";

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

export const listBakeryActivityLogsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  userId: z.string().trim().min(1).max(64).optional(),
  action: z.string().trim().min(1).max(80).optional(),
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

export type ListBakeryActivityLogsQuery = z.infer<
  typeof listBakeryActivityLogsQuerySchema
>;
