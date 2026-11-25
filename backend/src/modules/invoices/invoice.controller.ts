import type { Request, Response } from "express";

import { sendSuccess } from "../../utils/api-response.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { requireUser } from "../../utils/require-user.js";
import {
  createInvoiceSchema,
  listInvoicesQuerySchema,
} from "./invoice.schema.js";
import {
  createInvoice,
  getInvoice,
  listInvoices,
} from "./invoice.service.js";

function routeId(req: Request) {
  const id = req.params.id;
  return typeof id === "string" ? id : "";
}

export const listInvoicesHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const query = listInvoicesQuerySchema.parse(req.query);
    const { invoices, meta } = await listInvoices(query);

    return sendSuccess(res, {
      message: "Daftar invoice berhasil diambil",
      data: invoices,
      meta,
    });
  },
);

export const getInvoiceHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const invoice = await getInvoice(routeId(req));

    return sendSuccess(res, {
      message: "Detail invoice berhasil diambil",
      data: invoice,
    });
  },
);

export const createInvoiceHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const user = requireUser(req);
    const input = createInvoiceSchema.parse(req.body);
    const invoice = await createInvoice(input, user.id);

    return sendSuccess(res, {
      status: 201,
      message: "Invoice berhasil diterbitkan",
      data: invoice,
    });
  },
);

