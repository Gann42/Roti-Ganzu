import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import { saveProductImage } from "./product-upload.js";
import type {
  CreateProductInput,
  UpdateProductInput,
  UpdateProductStatusInput,
  UploadProductImageInput,
} from "./product.schema.js";
import { listProductsQuerySchema } from "./product.schema.js";
import {
  createProduct,
  deleteProduct,
  getProductById,
  listProducts,
  updateProduct,
  updateProductStatus,
} from "./product.service.js";

function getIdParam(req: Request): string {
  const id = req.params.id;
  return Array.isArray(id) ? (id[0] ?? "") : (id ?? "");
}

export const listProductsHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const query = listProductsQuerySchema.parse(req.query);
    const result = await listProducts(query, actor.role);

    return sendSuccess(res, {
      message: "Daftar produk berhasil diambil",
      data: result.products,
      meta: result.meta,
    });
  },
);

export const getProductByIdHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const product = await getProductById(getIdParam(req), actor.role);

    return sendSuccess(res, {
      message: "Detail produk berhasil diambil",
      data: product,
    });
  },
);

export const uploadProductImageHandler = asyncHandler(
  async (req: Request, res: Response) => {
    requireUser(req);
    const input = req.body as UploadProductImageInput;
    const saved = await saveProductImage(input);

    return sendSuccess(res, {
      status: 201,
      message: "Gambar produk berhasil diunggah",
      data: saved,
    });
  },
);

export const createProductHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as CreateProductInput;
    const created = await createProduct(input, actor.id);

    return sendSuccess(res, {
      status: 201,
      message: "Produk baru berhasil ditambahkan",
      data: created,
    });
  },
);

export const updateProductHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as UpdateProductInput;
    const updated = await updateProduct(getIdParam(req), input, actor.id);

    return sendSuccess(res, {
      message: "Data produk berhasil diperbarui",
      data: updated,
    });
  },
);

export const updateProductStatusHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as UpdateProductStatusInput;
    const updated = await updateProductStatus(
      getIdParam(req),
      input.isActive,
      actor.id,
    );

    return sendSuccess(res, {
      message: input.isActive
        ? "Produk ditandai tersedia"
        : "Produk ditandai tidak tersedia",
      data: updated,
    });
  },
);

export const deleteProductHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const deleted = await deleteProduct(getIdParam(req), actor.id);

    return sendSuccess(res, {
      message: "Produk berhasil dihapus",
      data: deleted,
    });
  },
);
