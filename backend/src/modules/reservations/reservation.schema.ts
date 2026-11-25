import { z } from "zod";

const dateOnlySchema = z
  .string()
  .trim()
  .refine((value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }

    const parsed = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "Tanggal harus valid dengan format YYYY-MM-DD.")
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

const moneySchema = z.coerce
  .number()
  .min(0, "Nominal tidak boleh negatif.")
  .max(1_000_000_000, "Nominal terlalu besar.");

const firstQueryValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

export const createReservationSchema = z
  .object({
    guestId: z.string().trim().min(1, "guestId wajib diisi."),
    roomId: z.string().trim().min(1, "roomId wajib diisi."),
    // Pembuat reservasi diambil dari token autentikasi, bukan dari body,
    // agar pengguna tidak dapat mengaku sebagai pengguna lain.
    checkInDate: dateOnlySchema,
    checkOutDate: dateOnlySchema,
    numberOfGuests: z.coerce
      .number()
      .int()
      .min(1, "Jumlah tamu minimal 1.")
      .max(20, "Jumlah tamu maksimal 20."),
    discount: moneySchema.default(0),
    tax: moneySchema.default(0),
    notes: z.string().trim().max(2_000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.checkOutDate <= data.checkInDate) {
      ctx.addIssue({
        code: "custom",
        path: ["checkOutDate"],
        message: "Tanggal check-out harus setelah tanggal check-in.",
      });
    }
  });

export const updateReservationSchema = z
  .object({
    roomId: z.string().trim().min(1, "roomId tidak boleh kosong.").optional(),
    checkInDate: dateOnlySchema.optional(),
    checkOutDate: dateOnlySchema.optional(),
    numberOfGuests: z.coerce
      .number()
      .int()
      .min(1, "Jumlah tamu minimal 1.")
      .max(20, "Jumlah tamu maksimal 20.")
      .optional(),
    discount: moneySchema.optional(),
    tax: moneySchema.optional(),
    notes: z.string().trim().max(2_000).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.checkInDate && data.checkOutDate && data.checkOutDate <= data.checkInDate) {
      ctx.addIssue({
        code: "custom",
        path: ["checkOutDate"],
        message: "Tanggal check-out harus setelah tanggal check-in.",
      });
    }
  });

export const updateReservationStatusSchema = z.object({
  status: z.enum(
    ["PENDING", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED"],
    {
      error: "Status reservasi tidak valid. Pilih antara PENDING, CONFIRMED, CHECKED_IN, CHECKED_OUT, atau CANCELLED.",
    },
  ),
  notes: z.string().trim().max(2_000).optional(),
});

export const listReservationsQuerySchema = z.object({
  q: z.preprocess(
    firstQueryValue,
    z.string().trim().max(100, "Kata kunci terlalu panjang.").optional(),
  ),
  status: z.preprocess(
    firstQueryValue,
    z
      .enum(["PENDING", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED"])
      .optional(),
  ),
  roomId: z.preprocess(firstQueryValue, z.string().trim().optional()),
  roomTypeId: z.preprocess(firstQueryValue, z.string().trim().optional()),
  guestId: z.preprocess(firstQueryValue, z.string().trim().optional()),
  startDate: z.preprocess(
    firstQueryValue,
    dateOnlySchema.optional(),
  ),
  endDate: z.preprocess(
    firstQueryValue,
    dateOnlySchema.optional(),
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

export type CreateReservationInput = z.infer<typeof createReservationSchema>;
export type UpdateReservationInput = z.infer<typeof updateReservationSchema>;
export type UpdateReservationStatusInput = z.infer<
  typeof updateReservationStatusSchema
>;
export type ListReservationsQuery = z.infer<typeof listReservationsQuerySchema>;
