import express, { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  createProductHandler,
  deleteProductHandler,
  getProductByIdHandler,
  listProductsHandler,
  updateProductHandler,
  updateProductStatusHandler,
  uploadProductImageHandler,
} from "./product.controller.js";
import {
  createProductSchema,
  updateProductSchema,
  updateProductStatusSchema,
  uploadProductImageSchema,
} from "./product.schema.js";

export const productRouter = Router();

productRouter.use(authenticateToken);

// Upload gambar produk khusus ADMIN (maksimal payload base64 ~4mb untuk file <= 2 MB).
productRouter.post(
  "/upload-image",
  authorizeRole("ADMIN"),
  express.json({ limit: "4mb" }),
  validateRequest(uploadProductImageSchema),
  uploadProductImageHandler,
);

// ADMIN dan CASHIER dapat melihat katalog produk (CASHIER hanya produk tersedia tanpa modal).
productRouter.get("/", authorizeRole("ADMIN", "CASHIER"), listProductsHandler);
productRouter.get(
  "/:id",
  authorizeRole("ADMIN", "CASHIER"),
  getProductByIdHandler,
);

// Hanya ADMIN yang dapat mengelola produk.
productRouter.post(
  "/",
  authorizeRole("ADMIN"),
  validateRequest(createProductSchema),
  createProductHandler,
);
productRouter.put(
  "/:id",
  authorizeRole("ADMIN"),
  validateRequest(updateProductSchema),
  updateProductHandler,
);
productRouter.patch(
  "/:id/status",
  authorizeRole("ADMIN"),
  validateRequest(updateProductStatusSchema),
  updateProductStatusHandler,
);
productRouter.delete("/:id", authorizeRole("ADMIN"), deleteProductHandler);
