import { Router } from "express";

import { authenticateToken } from "../../middlewares/authenticate-token.js";
import { authorizeRole } from "../../middlewares/authorize-role.js";
import { validateRequest } from "../../middlewares/validate-request.js";
import {
  createRecipeHandler,
  deleteRecipeHandler,
  getRecipeByIdHandler,
  getRecipeByProductIdHandler,
  listRecipesHandler,
  updateRecipeHandler,
  updateRecipeStatusHandler,
} from "./recipe.controller.js";
import {
  createRecipeSchema,
  updateRecipeSchema,
  updateRecipeStatusSchema,
} from "./recipe.schema.js";

export const recipeRouter = Router();

// Seluruh modul manajemen resep produk khusus ADMIN.
recipeRouter.use(authenticateToken, authorizeRole("ADMIN"));

recipeRouter.get("/", listRecipesHandler);
recipeRouter.get("/by-product/:productId", getRecipeByProductIdHandler);
recipeRouter.get("/:id", getRecipeByIdHandler);

recipeRouter.post("/", validateRequest(createRecipeSchema), createRecipeHandler);

recipeRouter.put(
  "/:id",
  validateRequest(updateRecipeSchema),
  updateRecipeHandler,
);

recipeRouter.patch(
  "/:id/status",
  validateRequest(updateRecipeStatusSchema),
  updateRecipeStatusHandler,
);

recipeRouter.delete("/:id", deleteRecipeHandler);
