import { z } from "zod";

const firstQueryValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

export const createInvoiceSchema = z.object({
  reservationId: z
    .string({ error: "reservationId wajib diisi." })
    .trim()
    .min(1, "reservationId tidak boleh kosong."),
});

export const listInvoicesQuerySchema = z.object({
  q: z.preprocess(
    firstQueryValue,
    z.string().trim().max(100, "Kata kunci terlalu panjang.").optional(),
  ),
  reservationId: z.preprocess(firstQueryValue, z.string().trim().optional()),
  startDate: z.preprocess(
    firstQueryValue,
    z
      .string()
      .trim()
      .refine((val) => !val || !Number.isNaN(new Date(val).getTime()), {
        message: "Format startDate tidak valid.",
      })
      .optional(),
  ),
  endDate: z.preprocess(
    firstQueryValue,
    z
      .string()
      .trim()
      .refine((val) => !val || !Number.isNaN(new Date(val).getTime()), {
        message: "Format endDate tidak valid.",
      })
      .optional(),
  ),
  page: z.preprocess(
    (value) => {
      if (value === undefined || value === "") return 1;
      return Number(firstQueryValue(value));
    },
    z.number().int("Halaman harus bilangan bulat.").min(1, "Halaman minimal 1."),
  ),
  pageSize: z.preprocess(
    (value) => {
      if (value === undefined || value === "") return 10;
      return Number(firstQueryValue(value));
    },
    z
      .number()
      .int("Ukuran halaman harus bilangan bulat.")
      .min(1, "Ukuran halaman minimal 1.")
      .max(100, "Ukuran halaman maksimal 100."),
  ),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
export type ListInvoicesQuery = z.infer<typeof listInvoicesQuerySchema>;

