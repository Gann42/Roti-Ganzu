import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import {
  createMidtransSnapToken,
  getMidtransClientConfig,
  getMidtransTransactionStatus,
} from "./midtrans.service.js";
import type {
  CreateMidtransSnapSchemaInput,
  CreateSaleInput,
} from "./sale.schema.js";
import {
  dashboardSummaryQuerySchema,
  listSalesQuerySchema,
} from "./sale.schema.js";
import {
  createSale,
  getBakeryDashboardSummary,
  getSaleById,
  listSales,
} from "./sale.service.js";

function getIdParam(req: Request): string {
  const val = req.params.id;
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export const createSaleHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as CreateSaleInput;
    const result = await createSale(input, actor.id, actor.role);

    return sendSuccess(res, {
      status: result.idempotentReplay ? 200 : 201,
      message: result.idempotentReplay
        ? "Transaksi sudah pernah diproses sebelumnya"
        : "Transaksi penjualan berhasil disimpan",
      data: result.sale,
      meta: {
        idempotentReplay: result.idempotentReplay,
      },
    });
  },
);

export const listSalesHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const query = listSalesQuerySchema.parse(req.query);
    const result = await listSales(query, actor.id, actor.role);

    return sendSuccess(res, {
      message: "Riwayat transaksi penjualan berhasil diambil",
      data: result.sales,
      meta: result.meta,
    });
  },
);

export const getSaleByIdHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const sale = await getSaleById(getIdParam(req), actor.id, actor.role);

    return sendSuccess(res, {
      message: "Detail transaksi penjualan berhasil diambil",
      data: sale,
    });
  },
);

export const getBakeryDashboardSummaryHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const query = dashboardSummaryQuerySchema.parse(req.query);
    const summary = await getBakeryDashboardSummary(
      query,
      actor.id,
      actor.role,
    );

    return sendSuccess(res, {
      message: "Ringkasan dashboard GANZU BAKERY berhasil diambil",
      data: summary,
    });
  },
);

export const getMidtransConfigHandler = asyncHandler(
  async (req: Request, res: Response) => {
    requireUser(req);
    const config = getMidtransClientConfig();

    return sendSuccess(res, {
      message: "Konfigurasi Midtrans POS berhasil diambil",
      data: config,
    });
  },
);

export const createMidtransSnapTokenHandler = asyncHandler(
  async (req: Request, res: Response) => {
    requireUser(req);
    const body = req.body as CreateMidtransSnapSchemaInput;

    const result = await createMidtransSnapToken(body);

    return sendSuccess(res, {
      status: 201,
      message: "Token Midtrans Snap berhasil dibuat",
      data: result,
    });
  },
);

export const checkMidtransStatusHandler = asyncHandler(
  async (req: Request, res: Response) => {
    requireUser(req);
    const orderId = String(req.params.orderId || "").trim();
    const result = await getMidtransTransactionStatus(orderId);

    return sendSuccess(res, {
      message: "Status transaksi Midtrans berhasil diambil",
      data: result,
    });
  },
);

