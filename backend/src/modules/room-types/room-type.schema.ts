import { z } from "zod";

const optionalText = (max: number, label: string) =>
  z.preprocess(
    (value) => {
      if (value === null) return null;
      if (typeof value === "string" && value.trim() === "") return null;
      return value;
    },
    z.string().trim().max(max, `${label} terlalu panjang.`).nullable().optional(),
  );

const facilitiesSchema = z
  .array(z.string().trim().min(1, "Fasilitas tidak boleh kosong.").max(80))
  .max(30, "Maksimal 30 fasilitas.")
  .default([])
  .transform((facilities) => [
    ...new Set(facilities.map((facility) => facility.trim()).filter(Boolean)),
  ]);

export const roomTypeInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama tipe kamar minimal 2 karakter.")
    .max(80, "Nama tipe kamar terlalu panjang."),
  description: optionalText(2_000, "Deskripsi"),
  capacity: z.coerce
    .number()
    .int("Kapasitas harus bilangan bulat.")
    .min(1, "Kapasitas minimal 1 orang.")
    .max(20, "Kapasitas maksimal 20 orang."),
  size: z.coerce
    .number()
    .int("Luas kamar harus bilangan bulat.")
    .min(1, "Luas kamar minimal 1 m².")
    .max(1_000, "Luas kamar terlalu besar."),
  facilities: facilitiesSchema,
  price: z.coerce
    .number()
    .positive("Harga kamar harus lebih dari 0.")
    .max(1_000_000_000, "Harga terlalu besar."),
  image: optionalText(2_048, "URL gambar"),
});

export const updateRoomTypeStatusSchema = z.object({
  isActive: z.boolean({
    error: "Status aktif harus berupa boolean.",
  }),
});

const firstQueryValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

export const listRoomTypesQuerySchema = z.object({
  q: z.preprocess(
    firstQueryValue,
    z.string().trim().max(100, "Kata kunci terlalu panjang.").optional(),
  ),
  isActive: z.preprocess(
    firstQueryValue,
    z
      .enum(["true", "false"], {
        error: "Filter status aktif harus true atau false.",
      })
      .transform((value) => value === "true")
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

export type RoomTypeInput = z.infer<typeof roomTypeInputSchema>;
export type ListRoomTypesQuery = z.infer<typeof listRoomTypesQuerySchema>;
