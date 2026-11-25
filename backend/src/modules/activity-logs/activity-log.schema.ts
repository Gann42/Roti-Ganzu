import { z } from "zod";

const firstQueryValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

const optionalFilter = (label: string, max: number) =>
  z.preprocess(
    firstQueryValue,
    z
      .string()
      .trim()
      .max(max, `${label} terlalu panjang.`)
      .optional(),
  );

export const listActivityLogsQuerySchema = z.object({
  q: optionalFilter("Kata kunci", 100),
  action: optionalFilter("Aksi", 100),
  entity: optionalFilter("Entitas", 100),
  page: z.preprocess(
    (value) => {
      if (value === undefined || value === "") return 1;
      return Number(firstQueryValue(value));
    },
    z.number().int("Halaman harus bilangan bulat.").min(1, "Halaman minimal 1."),
  ),
  pageSize: z.preprocess(
    (value) => {
      if (value === undefined || value === "") return 20;
      return Number(firstQueryValue(value));
    },
    z
      .number()
      .int("Ukuran halaman harus bilangan bulat.")
      .min(1, "Ukuran halaman minimal 1.")
      .max(100, "Ukuran halaman maksimal 100."),
  ),
});

export type ListActivityLogsQuery = z.infer<
  typeof listActivityLogsQuerySchema
>;
