import type { NextFunction, Request, Response } from "express";

import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/api-response.js";
import { requireUser } from "../../utils/require-user.js";
import {
  listPurchasesQuerySchema,
  type CreatePurchaseInput,
  type ReceivePurchaseInput,
  type RecordPurchasePaymentInput,
  type UpdatePurchaseInput,
  type UpdatePurchaseStatusInput,
} from "./purchase.schema.js";
import {
  createPurchase,
  getPurchaseById,
  getPurchaseDashboardSummary,
  listPurchases,
  receivePurchaseGoods,
  recordPurchasePayment,
  updatePurchase,
  updatePurchaseStatus,
} from "./purchase.service.js";

function readParamId(req: Request): string {
  const id = req.params.id;
  if (typeof id !== "string" || id.trim().length === 0) {
    throw ApiError.badRequest("ID pembelian tidak valid.");
  }
  return id.trim();
}

export async function getPurchaseSummaryHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    requireUser(req);
    const summary = await getPurchaseDashboardSummary();
    return sendSuccess(res, {
      data: summary,
      message: "Ringkasan pembelian GANZU BAKERY berhasil diambil.",
    });
  } catch (error) {
    return next(error);
  }
}

export async function listPurchasesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    requireUser(req);
    const parsed = listPurchasesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return next(
        ApiError.badRequest(
          parsed.error.issues[0]?.message ??
            "Parameter pencarian pembelian tidak valid.",
        ),
      );
    }

    const result = await listPurchases(parsed.data);
    return sendSuccess(res, {
      data: result.purchases,
      message: "Daftar pembelian berhasil diambil.",
      meta: result.meta,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getPurchaseByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    requireUser(req);
    const purchase = await getPurchaseById(readParamId(req));
    return sendSuccess(res, {
      data: purchase,
      message: "Detail pembelian berhasil diambil.",
    });
  } catch (error) {
    return next(error);
  }
}

export async function createPurchaseHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req);
    const body = req.body as CreatePurchaseInput;
    const { purchase, replayed } = await createPurchase(body, user.id);

    return sendSuccess(res, {
      data: purchase,
      message: replayed
        ? `Pembelian ${purchase.purchaseNumber} sudah tercatat sebelumnya (idempotent replay).`
        : `Pembelian ${purchase.purchaseNumber} berhasil dibuat.`,
      status: replayed ? 200 : 201,
      meta: { replayed },
    });
  } catch (error) {
    return next(error);
  }
}

export async function updatePurchaseHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req);
    const body = req.body as UpdatePurchaseInput;
    const purchase = await updatePurchase(readParamId(req), body, user.id);
    return sendSuccess(res, {
      data: purchase,
      message: `Pembelian ${purchase.purchaseNumber} berhasil diperbarui.`,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updatePurchaseStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req);
    const body = req.body as UpdatePurchaseStatusInput;
    const purchase = await updatePurchaseStatus(readParamId(req), body, user.id);
    return sendSuccess(res, {
      data: purchase,
      message: `Status pembelian ${purchase.purchaseNumber} berhasil diubah menjadi ${purchase.status}.`,
    });
  } catch (error) {
    return next(error);
  }
}

export async function receivePurchaseGoodsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req);
    const body = req.body as ReceivePurchaseInput;
    const { purchase, receipt, replayed } = await receivePurchaseGoods(
      readParamId(req),
      body,
      user.id,
    );

    return sendSuccess(res, {
      data: { purchase, receipt },
      message: replayed
        ? `Penerimaan ${receipt.receiptNumber} sudah diproses sebelumnya (idempotent replay, stok tidak digandakan).`
        : `Penerimaan barang ${receipt.receiptNumber} berhasil dicatat dan stok produk telah diperbarui.`,
      status: replayed ? 200 : 201,
      meta: { replayed },
    });
  } catch (error) {
    return next(error);
  }
}

export async function recordPurchasePaymentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req);
    const body = req.body as RecordPurchasePaymentInput;
    const { purchase, payment, replayed } = await recordPurchasePayment(
      readParamId(req),
      body,
      user.id,
    );

    return sendSuccess(res, {
      data: { purchase, payment },
      message: replayed
        ? `Pembayaran ${payment.paymentNumber} sudah dicatat sebelumnya (idempotent replay).`
        : `Pembayaran pembelian ${payment.paymentNumber} berhasil dicatat.`,
      status: replayed ? 200 : 201,
      meta: { replayed },
    });
  } catch (error) {
    return next(error);
  }
}
