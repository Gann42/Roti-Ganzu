import { z } from "zod";

const emptyToNull = (value: unknown) => {
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
};

const optionalText = (max: number, label: string) =>
  z.preprocess(
    (value) => {
      if (value === null) return null;
      if (typeof value === "string" && value.trim() === "") return null;
      return value;
    },
    z.string().trim().max(max, `${label} terlalu panjang.`).nullable().optional(),
  );

const optionalEmail = z.preprocess(
  emptyToNull,
  z
    .string()
    .trim()
    .max(255, "Email terlalu panjang.")
    .email("Format email tidak valid.")
    .transform((value) => value.toLowerCase())
    .nullable()
    .optional(),
);

const phoneSchema = z
  .string({ error: "Nomor telepon wajib diisi." })
  .trim()
  .min(1, "Nomor telepon wajib diisi.")
  // Spasi, tanda hubung, titik, dan tanda kurung umum dipakai saat menulis
  // nomor telepon; simpan dalam bentuk yang konsisten agar mudah dicari.
  .transform((value) => value.replace(/[\s().-]/g, ""))
  .pipe(
    z
      .string()
      .regex(
        /^\+?[0-9]{8,15}$/,
        "Format nomor telepon tidak valid. Gunakan 8-15 digit, boleh diawali +.",
      ),
  );

const identityNumberSchema = z.preprocess(
  emptyToNull,
  z
    .string()
    .trim()
    .min(3, "Nomor identitas minimal 3 karakter.")
    .max(50, "Nomor identitas terlalu panjang.")
    .nullable()
    .optional(),
);

export const guestInputSchema = z.object({
  fullName: z
    .string({ error: "Nama tamu wajib diisi." })
    .trim()
    .min(2, "Nama tamu minimal 2 karakter.")
    .max(120, "Nama tamu terlalu panjang."),
  email: optionalEmail,
  phone: phoneSchema,
  identityNumber: identityNumberSchema,
  address: optionalText(2_000, "Alamat"),
});

const firstQueryValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

export const listGuestsQuerySchema = z.object({
  q: z.preprocess(
    firstQueryValue,
    z.string().trim().max(100, "Kata kunci terlalu panjang.").optional(),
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

export type GuestInput = z.infer<typeof guestInputSchema>;
export type ListGuestsQuery = z.infer<typeof listGuestsQuerySchema>;
