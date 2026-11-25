import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
  UpdateCategoryStatusInput,
} from "./category.schema.js";
import { listCategoriesQuerySchema } from "./category.schema.js";
import {
  createCategory,
  deleteCategory,
  getCategoryById,
  listCategories,
  updateCategory,
  updateCategoryStatus,
} from "./category.service.js";

function getIdParam(req: Request): string {
  const id = req.params.id;
  return Array.isArray(id) ? (id[0] ?? "") : (id ?? "");
}

export const listCategoriesHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const query = listCategoriesQuerySchema.parse(req.query);
    const result = await listCategories(query, actor.role);

    return sendSuccess(res, {
      message: "Daftar kategori produk berhasil diambil",
      data: result.categories,
      meta: result.meta,
    });
  },
);

export const getCategoryByIdHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const category = await getCategoryById(getIdParam(req), actor.role);

    return sendSuccess(res, {
      message: "Detail kategori produk berhasil diambil",
      data: category,
    });
  },
);

export const createCategoryHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as CreateCategoryInput;
    const created = await createCategory(input, actor.id);

    return sendSuccess(res, {
      status: 201,
      message: "Kategori produk berhasil ditambahkan",
      data: created,
    });
  },
);

export const updateCategoryHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as UpdateCategoryInput;
    const updated = await updateCategory(getIdParam(req), input, actor.id);

    return sendSuccess(res, {
      message: "Kategori produk berhasil diperbarui",
      data: updated,
    });
  },
);

export const updateCategoryStatusHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as UpdateCategoryStatusInput;
    const updated = await updateCategoryStatus(
      getIdParam(req),
      input.isActive,
      actor.id,
    );

    return sendSuccess(res, {
      message: input.isActive
        ? "Kategori produk berhasil diaktifkan"
        : "Kategori produk berhasil dinonaktifkan",
      data: updated,
    });
  },
);

export const deleteCategoryHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const deleted = await deleteCategory(getIdParam(req), actor.id);

    return sendSuccess(res, {
      message: "Kategori produk berhasil dihapus",
      data: deleted,
    });
  },
);
