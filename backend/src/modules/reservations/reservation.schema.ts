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

export type CreateReservationInput = z.infer<typeof createReservationSchema>;
