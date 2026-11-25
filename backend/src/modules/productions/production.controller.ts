import type { NextFunction, Request, Response } from "express";

import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/api-response.js";
import { requireUser } from "../../utils/require-user.js";
import {
  listProductionsQuerySchema,
  previewProductionQuerySchema,
  type CreateProductionInput,
} from "./production.schema.js";
import {
  createProduction,
  getProductionById,
  listProductions,
  previewProduction,
} from "./production.service.js";

function readParamId(req: Request): string {
  const id = req.params.id;
  if (typeof id !== "string" || id.trim().length === 0) {
    throw ApiError.badRequest("ID produksi tidak valid.");
  }
  return id.trim();
}

export async function previewProductionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    requireUser(req);
    const parsed = previewProductionQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return next(
        ApiError.badRequest(
          parsed.error.issues[0]?.message ??
            "Parameter simulasi produksi tidak valid.",
        ),
      );
    }

    const preview = await previewProduction(parsed.data);
    return sendSuccess(res, {
      data: preview,
      message: "Simulasi kebutuhan bahan baku & biaya produksi berhasil dihitung.",
    });
  } catch (error) {
    return next(error);
  }
}

export async function listProductionsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    requireUser(req);
    const parsed = listProductionsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return next(
        ApiError.badRequest(
          parsed.error.issues[0]?.message ??
            "Parameter pencarian riwayat produksi tidak valid.",
        ),
      );
    }

    const result = await listProductions(parsed.data);
    return sendSuccess(res, {
      data: result.productions,
      message: "Riwayat produksi berhasil diambil.",
      meta: result.meta,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getProductionByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    requireUser(req);
    const production = await getProductionById(readParamId(req));
    return sendSuccess(res, {
      data: production,
      message: "Detail transaksi produksi berhasil diambil.",
    });
  } catch (error) {
    return next(error);
  }
}

export async function createProductionHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req);
    const body = req.body as CreateProductionInput;
    const { production, replayed } = await createProduction(body, user.id);

    return sendSuccess(res, {
      data: production,
      message: replayed
        ? `Produksi ${production.productionNumber} sudah tercatat sebelumnya (idempotent replay, stok tidak digandakan).`
        : `Produksi ${production.productionNumber} berhasil dicatat dan stok telah diperbarui.`,
      status: replayed ? 200 : 201,
      meta: { replayed },
    });
  } catch (error) {
    return next(error);
  }
}
