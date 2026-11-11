import { z } from "zod";

export const roomStatusSchema = z.enum(
  ["AVAILABLE", "OCCUPIED", "CLEANING", "MAINTENANCE"],
  {
    error: "Status kamar tidak valid.",
  },
);

const roomNumberSchema = z
  .string()
  .trim()
  .min(1, "Nomor kamar wajib diisi.")
  .max(20, "Nomor kamar maksimal 20 karakter.")
  .regex(
    /^[A-Za-z0-9-]+$/,
    "Nomor kamar hanya boleh berisi huruf, angka, dan tanda hubung.",
  )
  .transform((value) => value.toUpperCase());

const descriptionSchema = z.preprocess(
  (value) => {
    if (value === null) return null;
    if (typeof value === "string" && value.trim() === "") return null;
    return value;
  },
  z.string().trim().max(2_000, "Deskripsi terlalu panjang.").nullable().optional(),
);

const createRoomBaseSchema = z.object({
  roomNumber: roomNumberSchema,
  roomTypeId: z.string().trim().min(1, "Tipe kamar wajib dipilih."),
  floor: z.coerce
    .number()
    .int("Lantai harus bilangan bulat.")
    .min(1, "Lantai minimal 1.")
    .max(100, "Lantai maksimal 100."),
  description: descriptionSchema,
});

export const createRoomSchema = createRoomBaseSchema.extend({
  status: roomStatusSchema.default("AVAILABLE"),
});

export const updateRoomSchema = createRoomBaseSchema;

export const updateRoomStatusSchema = z.object({
  status: roomStatusSchema,
});

const firstQueryValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

const optionalInteger = (min: number, max: number, label: string) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === "") return undefined;
      return Number(firstQueryValue(value));
    },
    z
      .number()
      .int(`${label} harus bilangan bulat.`)
      .min(min, `${label} minimal ${min}.`)
      .max(max, `${label} maksimal ${max}.`)
      .optional(),
  );

export const listRoomsQuerySchema = z.object({
  q: z.preprocess(
    firstQueryValue,
    z.string().trim().max(100, "Kata kunci terlalu panjang.").optional(),
  ),
  roomTypeId: z.preprocess(
    firstQueryValue,
    z.string().trim().min(1, "Tipe kamar tidak valid.").optional(),
  ),
  floor: optionalInteger(1, 100, "Lantai"),
  status: z.preprocess(firstQueryValue, roomStatusSchema.optional()),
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

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type UpdateRoomInput = z.infer<typeof updateRoomSchema>;
export type ListRoomsQuery = z.infer<typeof listRoomsQuerySchema>;
