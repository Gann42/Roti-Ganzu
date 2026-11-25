import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import type {
  CreateSupplierInput,
  UpdateSupplierInput,
  UpdateSupplierStatusInput,
} from "./supplier.schema.js";
import { listSuppliersQuerySchema } from "./supplier.schema.js";
import {
  createSupplier,
  deleteSupplier,
  getSupplierById,
  listSuppliers,
  updateSupplier,
  updateSupplierStatus,
} from "./supplier.service.js";

function getIdParam(req: Request): string {
  const id = req.params.id;
  return Array.isArray(id) ? (id[0] ?? "") : (id ?? "");
}

export const listSuppliersHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listSuppliersQuerySchema.parse(req.query);
    const result = await listSuppliers(query);

    return sendSuccess(res, {
      message: "Daftar supplier berhasil diambil",
      data: result.suppliers,
      meta: result.meta,
    });
  },
);

export const getSupplierByIdHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const supplier = await getSupplierById(getIdParam(req));

    return sendSuccess(res, {
      message: "Detail supplier berhasil diambil",
      data: supplier,
    });
  },
);

export const createSupplierHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as CreateSupplierInput;
    const created = await createSupplier(input, actor.id);

    return sendSuccess(res, {
      status: 201,
      message: "Supplier baru berhasil ditambahkan",
      data: created,
    });
  },
);

export const updateSupplierHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as UpdateSupplierInput;
    const updated = await updateSupplier(getIdParam(req), input, actor.id);

    return sendSuccess(res, {
      message: "Data supplier berhasil diperbarui",
      data: updated,
    });
  },
);

export const updateSupplierStatusHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const input = req.body as UpdateSupplierStatusInput;
    const updated = await updateSupplierStatus(
      getIdParam(req),
      input.isActive,
      actor.id,
    );

    return sendSuccess(res, {
      message: input.isActive
        ? "Supplier berhasil diaktifkan"
        : "Supplier berhasil dinonaktifkan",
      data: updated,
    });
  },
);

export const deleteSupplierHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = requireUser(req);
    const deleted = await deleteSupplier(getIdParam(req), actor.id);

    return sendSuccess(res, {
      message: "Supplier berhasil dihapus",
      data: deleted,
    });
  },
);
