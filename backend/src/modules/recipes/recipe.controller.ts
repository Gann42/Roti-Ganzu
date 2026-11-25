import type { NextFunction, Request, Response } from "express";

import { ApiError } from "../../utils/api-error.js";
import { sendSuccess } from "../../utils/api-response.js";
import { requireUser } from "../../utils/require-user.js";
import {
  listRecipesQuerySchema,
  type CreateRecipeInput,
  type UpdateRecipeInput,
  type UpdateRecipeStatusInput,
} from "./recipe.schema.js";
import {
  createRecipe,
  deleteRecipe,
  getRecipeById,
  getRecipeByProductId,
  listRecipes,
  updateRecipe,
  updateRecipeStatus,
} from "./recipe.service.js";

function readParam(req: Request, key: string, label: string): string {
  const value = req.params[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw ApiError.badRequest(`${label} tidak valid.`);
  }
  return value.trim();
}

export async function listRecipesHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    requireUser(req);
    const parsed = listRecipesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return next(
        ApiError.badRequest(
          parsed.error.issues[0]?.message ??
            "Parameter pencarian resep tidak valid.",
        ),
      );
    }

    const result = await listRecipes(parsed.data);
    return sendSuccess(res, {
      data: result.recipes,
      message: "Daftar resep produk berhasil diambil.",
      meta: result.meta,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getRecipeByIdHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    requireUser(req);
    const recipe = await getRecipeById(readParam(req, "id", "ID resep"));
    return sendSuccess(res, {
      data: recipe,
      message: "Detail resep produk berhasil diambil.",
    });
  } catch (error) {
    return next(error);
  }
}

export async function getRecipeByProductIdHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    requireUser(req);
    const recipe = await getRecipeByProductId(
      readParam(req, "productId", "ID produk"),
    );
    return sendSuccess(res, {
      data: recipe,
      message: "Resep produk berhasil diambil.",
    });
  } catch (error) {
    return next(error);
  }
}

export async function createRecipeHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req);
    const body = req.body as CreateRecipeInput;
    const recipe = await createRecipe(body, user.id);

    return sendSuccess(res, {
      data: recipe,
      message: `Resep ${recipe.code} "${recipe.name}" berhasil dibuat.`,
      status: 201,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateRecipeHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req);
    const body = req.body as UpdateRecipeInput;
    const recipe = await updateRecipe(
      readParam(req, "id", "ID resep"),
      body,
      user.id,
    );

    return sendSuccess(res, {
      data: recipe,
      message: `Resep ${recipe.code} "${recipe.name}" berhasil diperbarui (v${recipe.version}).`,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateRecipeStatusHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req);
    const body = req.body as UpdateRecipeStatusInput;
    const recipe = await updateRecipeStatus(
      readParam(req, "id", "ID resep"),
      body,
      user.id,
    );

    return sendSuccess(res, {
      data: recipe,
      message: `Resep ${recipe.code} berhasil ${recipe.isActive ? "diaktifkan" : "dinonaktifkan"}.`,
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteRecipeHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const user = requireUser(req);
    const deleted = await deleteRecipe(
      readParam(req, "id", "ID resep"),
      user.id,
    );

    return sendSuccess(res, {
      data: deleted,
      message: `Resep ${deleted.code} "${deleted.name}" berhasil dihapus.`,
    });
  } catch (error) {
    return next(error);
  }
}
