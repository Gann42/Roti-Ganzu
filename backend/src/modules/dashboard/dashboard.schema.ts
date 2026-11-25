import { z } from "zod";

const firstQueryValue = (value: unknown) =>
  Array.isArray(value) ? value[0] : value;

export const dashboardQuerySchema = z.object({
  days: z.preprocess(
    (value) => {
      if (value === undefined || value === "") return 14;
      return Number(firstQueryValue(value));
    },
    z.union([z.literal(7), z.literal(14), z.literal(30)], {
      error: "Rentang hari harus 7, 14, atau 30.",
    }),
  ),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
