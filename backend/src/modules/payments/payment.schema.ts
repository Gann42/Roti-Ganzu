import { z } from "zod";

const firstQueryValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

const moneySchema = z.coerce
  .number({ error: "Nominal pembayaran wajib diisi dan berupa angka." })
  .positive("Nominal pembayaran harus lebih dari 0.")
  .max(1_000_000_000, "Nominal pembayaran terlalu besar.");

export const createPaymentSchema = z.object({
  reservationId: z
    .string({ error: "reservationId wajib diisi." })
    .trim()
    .min(1, "reservationId tidak boleh kosong."),
  amount: moneySchema,
  paymentMethod: z.enum(["CASH", "TRANSFER", "QRIS"], {
    error: "Metode pembayaran harus CASH, TRANSFER, atau QRIS.",
  }),
  paymentType: z.enum(["DEPOSIT", "SETTLEMENT"], {
    error: "Jenis pembayaran harus DEPOSIT atau SETTLEMENT.",
  }),
  paymentStatus: z
    .enum(["SUCCESS", "PENDING", "FAILED"], {
      error: "Status pembayaran harus SUCCESS, PENDING, atau FAILED.",
    })
    .default("SUCCESS"),
  notes: z
    .string()
    .trim()
    .max(1_000, "Catatan maksimal 1000 karakter.")
    .optional(),
  paymentDate: z
    .string()
    .trim()
    .refine((val) => !val || !Number.isNaN(new Date(val).getTime()), {
      message: "Format tanggal pembayaran tidak valid.",
    })
    .optional(),
});

export const updatePaymentStatusSchema = z.object({
  paymentStatus: z.enum(["SUCCESS", "PENDING", "FAILED"], {
    error: "Status pembayaran harus SUCCESS, PENDING, atau FAILED.",
  }),
  notes: z
    .string()
    .trim()
    .max(1_000, "Catatan maksimal 1000 karakter.")
    .optional(),
});

export const listPaymentsQuerySchema = z.object({
  q: z.preprocess(
    firstQueryValue,
    z.string().trim().max(100, "Kata kunci terlalu panjang.").optional(),
  ),
  reservationId: z.preprocess(firstQueryValue, z.string().trim().optional()),
  paymentMethod: z.preprocess(
    firstQueryValue,
    z.enum(["CASH", "TRANSFER", "QRIS"]).optional(),
  ),
  paymentType: z.preprocess(
    firstQueryValue,
    z.enum(["DEPOSIT", "SETTLEMENT"]).optional(),
  ),
  paymentStatus: z.preprocess(
    firstQueryValue,
    z.enum(["SUCCESS", "PENDING", "FAILED"]).optional(),
  ),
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

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type UpdatePaymentStatusInput = z.infer<typeof updatePaymentStatusSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;

