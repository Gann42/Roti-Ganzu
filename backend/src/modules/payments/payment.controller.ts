import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import {
  createPaymentSchema,
  listPaymentsQuerySchema,
  updatePaymentStatusSchema,
} from "./payment.schema.js";
import {
  createPayment,
  deletePayment,
  getPayment,
  listPayments,
  updatePaymentStatus,
} from "./payment.service.js";

function routeId(req: Request) {
  const id = req.params.id;
  return typeof id === "string" ? id : "";
}

export const listPaymentsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listPaymentsQuerySchema.parse(req.query);
    const { payments, meta } = await listPayments(query);

    return sendSuccess(res, {
      message: "Daftar pembayaran berhasil diambil",
      data: payments,
      meta,
    });
  },
);

export const getPaymentHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const payment = await getPayment(routeId(req));

    return sendSuccess(res, {
      message: "Detail pembayaran berhasil diambil",
      data: payment,
    });
  },
);

export const createPaymentHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const input = createPaymentSchema.parse(req.body);
    const payment = await createPayment(input, user.id);

    return sendSuccess(res, {
      status: 201,
      message: "Pembayaran berhasil dicatat",
      data: payment,
    });
  },
);

export const updatePaymentStatusHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const input = updatePaymentStatusSchema.parse(req.body);
    const payment = await updatePaymentStatus(
      routeId(req),
      input,
      user.id,
      user.role,
    );

    return sendSuccess(res, {
      message: "Status pembayaran berhasil diperbarui",
      data: payment,
    });
  },
);

export const deletePaymentHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const payment = await deletePayment(routeId(req), user.id, user.role);

    return sendSuccess(res, {
      message: "Pembayaran berhasil dihapus",
      data: payment,
    });
  },
);

