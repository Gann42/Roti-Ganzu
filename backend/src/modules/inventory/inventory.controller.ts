import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import type {
  StockAdjustmentInput,
  StockInInput,
  StockOutInput,
  StockWasteInput,
  UpdateMinStockInput,
} from "./inventory.schema.js";
import {
  listInventoryProductsQuerySchema,
  listMovementsQuerySchema,
} from "./inventory.schema.js";
import {
  listInventoryProducts,
  listStockMovements,
  recordStockAdjustment,
  recordStockIn,
  recordStockOut,
  recordStockWaste,
  updateProductMinStock,
} from "./inventory.service.js";

function getParam(req: Request, key: string): string {
  const val = req.params[key];
  return Array.isArray(val) ? (val[0] ?? "") : (val ?? "");
}

export const listInventoryProductsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const query = listInventoryProductsQuerySchema.parse(req.query);
    const result = await listInventoryProducts(query, actor.role);

    return sendSuccess(res, {
      message: "Data stok produk berhasil diambil",
      data: {
        products: result.products,
        alerts: result.alerts,
      },
      meta: result.meta,
    });
  },
);

export const listStockMovementsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const query = listMovementsQuerySchema.parse(req.query);
    const result = await listStockMovements(query, actor.role);

    return sendSuccess(res, {
      message: "Riwayat mutasi stok berhasil diambil",
      data: result.movements,
      meta: result.meta,
    });
  },
);

export const stockInHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as StockInInput;
    const movement = await recordStockIn(input, actor.id);

    return sendSuccess(res, {
      status: 201,
      message: "Stok masuk berhasil dicatat",
      data: movement,
    });
  },
);

export const stockOutHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as StockOutInput;
    const movement = await recordStockOut(input, actor.id);

    return sendSuccess(res, {
      status: 201,
      message: "Stok keluar berhasil dicatat",
      data: movement,
    });
  },
);

export const stockAdjustmentHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as StockAdjustmentInput;
    const movement = await recordStockAdjustment(input, actor.id);

    return sendSuccess(res, {
      status: 201,
      message: "Penyesuaian stok berhasil disimpan",
      data: movement,
    });
  },
);

export const stockWasteHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as StockWasteInput;
    const movement = await recordStockWaste(input, actor.id);

    return sendSuccess(res, {
      status: 201,
      message: "Pencatatan waste / kedaluwarsa berhasil disimpan",
      data: movement,
    });
  },
);

export const updateMinStockHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as UpdateMinStockInput;
    const product = await updateProductMinStock(
      getParam(req, "productId"),
      input.minStock,
      actor.id,
    );

    return sendSuccess(res, {
      message: "Batas minimum stok berhasil diperbarui",
      data: product,
    });
  },
);
