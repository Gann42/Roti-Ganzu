import { z } from "zod";

const dateStringRegex = /^\d{4}-\d{2}-\d{2}$/;

export const baseReportQuerySchema = z
  .object({
    startDate: z
      .string()
      .regex(dateStringRegex, "Format startDate harus YYYY-MM-DD")
      .optional(),
    endDate: z
      .string()
      .regex(dateStringRegex, "Format endDate harus YYYY-MM-DD")
      .optional(),
    roomTypeId: z.string().trim().min(1, "roomTypeId tidak boleh kosong").optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return data.startDate <= data.endDate;
      }
      return true;
    },
    {
      message: "startDate tidak boleh lebih besar dari endDate",
      path: ["startDate"],
    },
  );

export type BaseReportQuery = z.infer<typeof baseReportQuerySchema>;

export const revenueReportQuerySchema = baseReportQuerySchema.and(
  z.object({
    paymentMethod: z.enum(["CASH", "TRANSFER", "QRIS"]).optional(),
  }),
);

export type RevenueReportQuery = z.infer<typeof revenueReportQuerySchema>;

export const reservationReportQuerySchema = baseReportQuerySchema.and(
  z.object({
    status: z
      .enum(["PENDING", "CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED"])
      .optional(),
  }),
);

export type ReservationReportQuery = z.infer<typeof reservationReportQuerySchema>;

export const occupancyReportQuerySchema = baseReportQuerySchema;

export type OccupancyReportQuery = z.infer<typeof occupancyReportQuerySchema>;

export const paymentReportQuerySchema = baseReportQuerySchema.and(
  z.object({
    paymentMethod: z.enum(["CASH", "TRANSFER", "QRIS"]).optional(),
    paymentStatus: z.enum(["SUCCESS", "PENDING", "FAILED"]).optional(),
    paymentType: z.enum(["DEPOSIT", "SETTLEMENT"]).optional(),
  }),
);

export type PaymentReportQuery = z.infer<typeof paymentReportQuerySchema>;

export const roomReportQuerySchema = z.object({
  roomTypeId: z.string().trim().min(1, "roomTypeId tidak boleh kosong").optional(),
  status: z
    .enum(["AVAILABLE", "OCCUPIED", "CLEANING", "MAINTENANCE"])
    .optional(),
});

export type RoomReportQuery = z.infer<typeof roomReportQuerySchema>;
