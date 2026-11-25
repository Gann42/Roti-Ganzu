import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  createCategoryHandler,
  deleteCategoryHandler,
  getCategoryByIdHandler,
  listCategoriesHandler,
  updateCategoryHandler,
  updateCategoryStatusHandler,
} from "./category.controller.js";
import {
  createCategorySchema,
  updateCategorySchema,
  updateCategoryStatusSchema,
} from "./category.schema.js";

export const categoryRouter = Router();

categoryRouter.use(authenticateToken);

// ADMIN dan CASHIER dapat melihat daftar/detail kategori (CASHIER hanya kategori aktif).
categoryRouter.get("/", authorizeRole("ADMIN", "CASHIER"), listCategoriesHandler);
categoryRouter.get(
  "/:id",
  authorizeRole("ADMIN", "CASHIER"),
  getCategoryByIdHandler,
);

// Hanya ADMIN yang dapat mengelola kategori produk.
categoryRouter.post(
  "/",
  authorizeRole("ADMIN"),
  validateRequest(createCategorySchema),
  createCategoryHandler,
);
categoryRouter.put(
  "/:id",
  authorizeRole("ADMIN"),
  validateRequest(updateCategorySchema),
  updateCategoryHandler,
);
categoryRouter.patch(
  "/:id/status",
  authorizeRole("ADMIN"),
  validateRequest(updateCategoryStatusSchema),
  updateCategoryStatusHandler,
);
categoryRouter.delete("/:id", authorizeRole("ADMIN"), deleteCategoryHandler);
