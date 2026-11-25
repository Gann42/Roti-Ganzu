import { assertTestBackendReady } from "./_bakery-test-env.js";

import assert from "node:assert/strict";

import "../src/config/env.js";
import {
  disconnectBakeryPrisma,
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
} from "../src/lib/bakery-prisma.js";
import { AUTH_COOKIE_NAME } from "../src/modules/auth/auth.cookies.js";
import {
  createRecipeSchema,
  listRecipesQuerySchema,
  updateRecipeSchema,
  updateRecipeStatusSchema,
} from "../src/modules/recipes/recipe.schema.js";

/**
 * Integration Test Tahap 8.3 — Recipe Management & Estimated HPP GANZU BAKERY POS.
 *
 * Seluruh operasi tulis hanya dijalankan terhadap BAKERY_TEST_DATABASE_URL
 * (dijamin oleh _bakery-test-env.ts + assertTestBackendReady) dan dibersihkan
 * di blok finally.
 */

const baseUrl =
  process.env.BAKERY_TEST_BASE_URL ??
  process.env.AUTH_TEST_BASE_URL ??
  "http://localhost:4000";

const bakeryReady = isBakeryDatabaseConfigured();
const adminEmail = "admin@ganzubakery.local";
const cashierEmail = "kasir@ganzubakery.local";
const adminPassword =
  process.env.BAKERY_SEED_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD;
const cashierPassword =
  process.env.BAKERY_SEED_CASHIER_PASSWORD ??
  process.env.SEED_RECEPTIONIST_PASSWORD;

let passed = 0;
let failed = 0;
const failures: string[] = [];

function recordSync(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${passed + failed}. ${name}`);
  } catch (error) {
    failed += 1;
    failures.push(
      `${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
    console.error(`FAIL ${passed + failed}. ${name}`);
    console.error(
      `  ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function recordAsync(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${passed + failed}. ${name}`);
  } catch (error) {
    failed += 1;
    failures.push(
      `${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
    console.error(`FAIL ${passed + failed}. ${name}`);
    console.error(
      `  ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function loginCookie(email: string, password: string) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const setCookie = res.headers.get("set-cookie") ?? "";
  const match = setCookie.match(new RegExp(`${AUTH_COOKIE_NAME}=([^;]+)`));
  return { status: res.status, token: match?.[1] ?? null };
}

async function apiJson(
  endpoint: string,
  options: { method?: string; token?: string | null; body?: unknown } = {},
) {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.token) headers.Cookie = `${AUTH_COOKIE_NAME}=${options.token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: options.method ?? "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const body = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    message?: string;
    data?: unknown;
    meta?: Record<string, unknown>;
  };

  return { status: res.status, body };
}

interface RecipeData {
  id: string;
  code: string;
  productId: string;
  name: string;
  yieldQuantity: number;
  version: number;
  isActive: boolean;
  itemsCount: number;
  productionsCount: number;
  estimatedBatchCost: number;
  estimatedUnitHpp: number;
  estimatedMarginPerUnit: number;
  estimatedMarginPercent: number;
  costCoverage: "COMPLETE" | "PARTIAL" | "UNAVAILABLE";
  missingCostItemsCount: number;
  maxProducibleBatches: number;
  items: Array<{
    ingredientId: string;
    quantity: number;
    unit: string;
    estimatedUnitCost: number;
    costSource: string;
    estimatedLineCost: number;
  }>;
}

async function main() {
  await assertTestBackendReady(baseUrl);
  console.log(
    "\n=== INTEGRATION TEST TAHAP 8.3: RECIPE MANAGEMENT & ESTIMATED HPP ===\n",
  );

  // 1. Zod unit tests
  recordSync(
    "Validasi Zod recipe.schema (empty items, qty <= 0, yield <= 0, duplikat bahan baku)",
    () => {
      assert.equal(
        createRecipeSchema.safeParse({
          productId: "prod-1",
          name: "Resep Kosong",
          yieldQuantity: 10,
          items: [],
        }).success,
        false,
      );

      assert.equal(
        createRecipeSchema.safeParse({
          productId: "prod-1",
          name: "Resep Qty Nol",
          yieldQuantity: 10,
          items: [{ ingredientId: "ing-1", quantity: 0 }],
        }).success,
        false,
      );

      assert.equal(
        createRecipeSchema.safeParse({
          productId: "prod-1",
          name: "Resep Duplikat",
          yieldQuantity: 10,
          items: [
            { ingredientId: "ing-1", quantity: 100 },
            { ingredientId: "ing-1", quantity: 200 },
          ],
        }).success,
        false,
      );

      assert.equal(
        updateRecipeSchema.safeParse({
          name: "Resep Yield Negatif",
          yieldQuantity: 0,
          items: [{ ingredientId: "ing-1", quantity: 50 }],
        }).success,
        false,
      );

      assert.equal(
        updateRecipeStatusSchema.safeParse({ isActive: false }).success,
        true,
      );

      assert.equal(
        listRecipesQuerySchema.safeParse({ isActive: "true", page: 1 }).success,
        true,
      );

      const valid = createRecipeSchema.parse({
        productId: "prod-1",
        name: "Resep Croissant",
        yieldQuantity: 12,
        items: [{ ingredientId: "ing-1", quantity: 500, unit: "gram" }],
      });
      assert.equal(valid.yieldQuantity, 12);
      assert.equal(valid.isActive, true);
    },
  );

  if (!bakeryReady || !adminPassword || !cashierPassword) {
    throw new Error("Konfigurasi testing DB atau kredensial seed belum lengkap.");
  }

  // 2. Endpoint discovery & auth/RBAC
  await recordAsync(
    "GET / menampilkan /api/recipes & endpoint tanpa login ditolak (401)",
    async () => {
      const root = await apiJson("/");
      assert.equal(root.status, 200);
      const data = root.body.data as Record<string, unknown>;
      assert.equal(data.recipes, "/api/recipes");

      const unauthGet = await apiJson("/api/recipes");
      assert.equal(unauthGet.status, 401);

      const unauthPost = await apiJson("/api/recipes", {
        method: "POST",
        body: {},
      });
      assert.equal(unauthPost.status, 401);
    },
  );

  const adminLogin = await loginCookie(adminEmail, adminPassword);
  assert.equal(adminLogin.status, 200, "Admin login harus berhasil (200)");
  assert.ok(adminLogin.token);

  const cashierLogin = await loginCookie(cashierEmail, cashierPassword);
  assert.equal(cashierLogin.status, 200, "Cashier login harus berhasil (200)");
  assert.ok(cashierLogin.token);

  await recordAsync(
    "RBAC Kasir ditolak (403) pada seluruh endpoint /api/recipes",
    async () => {
      const g = await apiJson("/api/recipes", { token: cashierLogin.token });
      assert.equal(g.status, 403);

      const p = await apiJson("/api/recipes", {
        method: "POST",
        token: cashierLogin.token,
        body: {
          productId: "x",
          name: "Test",
          yieldQuantity: 1,
          items: [{ ingredientId: "y", quantity: 10 }],
        },
      });
      assert.equal(p.status, 403);

      const s = await apiJson("/api/recipes/fake-id/status", {
        method: "PATCH",
        token: cashierLogin.token,
        body: { isActive: false },
      });
      assert.equal(s.status, 403);

      const d = await apiJson("/api/recipes/fake-id", {
        method: "DELETE",
        token: cashierLogin.token,
      });
      assert.equal(d.status, 403);
    },
  );

  const prisma = getBakeryPrisma();
  const stamp = Date.now().toString().slice(-6);
  const createdProductIds: string[] = [];
  const createdRecipeIds: string[] = [];
  const createdPurchaseIds: string[] = [];

  try {
    const [category, supplier] = await Promise.all([
      prisma.category.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.supplier.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);
    assert.ok(category, "Minimal 1 kategori aktif dibutuhkan.");
    assert.ok(supplier, "Minimal 1 supplier aktif dibutuhkan.");

    // Buat 1 produk jadi uji, 2 bahan baku aktif, 1 bahan baku nonaktif, dan 1 produk jadi lain untuk negative test
    const createTestProduct = async (payload: Record<string, unknown>) => {
      const res = await apiJson("/api/products", {
        method: "POST",
        token: adminLogin.token,
        body: { categoryId: category.id, ...payload },
      });
      assert.equal(res.status, 201, res.body.message);
      const data = res.body.data as { id: string; name: string; sku: string };
      createdProductIds.push(data.id);
      return data;
    };

    const fgProduct = await createTestProduct({
      name: `QA83 Artisan Croissant ${stamp}`,
      sku: `QA83-FG-${stamp}`,
      productType: "FINISHED_GOOD",
      unit: "pcs",
      costPrice: 10000,
      sellingPrice: 25000,
      stock: 10,
      minStock: 2,
      isActive: true,
    });

    const otherFg = await createTestProduct({
      name: `QA83 Other Finished ${stamp}`,
      sku: `QA83-FG2-${stamp}`,
      productType: "FINISHED_GOOD",
      unit: "pcs",
      costPrice: 5000,
      sellingPrice: 15000,
      stock: 5,
      minStock: 1,
      isActive: true,
    });

    const rmFlour = await createTestProduct({
      name: `QA83 Tepung Terigu ${stamp}`,
      sku: `QA83-FLR-${stamp}`,
      productType: "RAW_MATERIAL",
      unit: "gram",
      costPrice: 20, // Rp 20 / gram
      sellingPrice: 0,
      stock: 5000,
      minStock: 1000,
      isActive: true,
    });

    const rmButter = await createTestProduct({
      name: `QA83 Mentega Unsalted ${stamp}`,
      sku: `QA83-BTR-${stamp}`,
      productType: "RAW_MATERIAL",
      unit: "gram",
      costPrice: 200, // Rp 200 / gram
      sellingPrice: 0,
      stock: 1500,
      minStock: 300,
      isActive: true,
    });

    const rmInactive = await createTestProduct({
      name: `QA83 Ragi Nonaktif ${stamp}`,
      sku: `QA83-OFF-${stamp}`,
      productType: "RAW_MATERIAL",
      unit: "gram",
      costPrice: 50,
      sellingPrice: 0,
      stock: 500,
      minStock: 50,
      isActive: false,
    });

    // 4. Validasi bisnis pembuatan resep (tolak target RAW_MATERIAL, ingredient FINISHED_GOOD, nonaktif, unit beda)
    await recordAsync(
      "POST /api/recipes menolak target RAW_MATERIAL, bahan FINISHED_GOOD, bahan nonaktif, & satuan tidak konsisten",
      async () => {
        // Target RAW_MATERIAL -> 400
        const badTarget = await apiJson("/api/recipes", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: rmFlour.id,
            name: "Resep Bahan Baku Salah",
            yieldQuantity: 1,
            items: [{ ingredientId: rmButter.id, quantity: 100 }],
          },
        });
        assert.equal(badTarget.status, 400);

        // Bahan FINISHED_GOOD -> 400
        const badIngFg = await apiJson("/api/recipes", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: fgProduct.id,
            name: "Resep Bahan Produk Jadi",
            yieldQuantity: 10,
            items: [{ ingredientId: otherFg.id, quantity: 2 }],
          },
        });
        assert.equal(badIngFg.status, 400);

        // Bahan nonaktif -> 400
        const badIngInactive = await apiJson("/api/recipes", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: fgProduct.id,
            name: "Resep Bahan Nonaktif",
            yieldQuantity: 10,
            items: [{ ingredientId: rmInactive.id, quantity: 50 }],
          },
        });
        assert.equal(badIngInactive.status, 400);

        // Satuan tidak sesuai satuan dasar bahan baku -> 400
        const badUnit = await apiJson("/api/recipes", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: fgProduct.id,
            name: "Resep Unit Beda",
            yieldQuantity: 10,
            items: [{ ingredientId: rmFlour.id, quantity: 1, unit: "kg" }],
          },
        });
        assert.equal(badUnit.status, 400);
        assert.match(badUnit.body.message ?? "", /gram/i);
      },
    );

    let createdRecipe: RecipeData | null = null;

    // 5. Membuat resep valid + hitung estimasi HPP + tolak duplikat produk jadi
    await recordAsync(
      "Admin dapat membuat resep multi-bahan, menghitung estimasi HPP akurat, & menolak duplikat resep produk yang sama",
      async () => {
        // 500g tepung * Rp20 = Rp10.000 + 250g mentega * Rp200 = Rp50.000 -> total Rp60.000 / 10 pcs = Rp6.000/pcs
        const res = await apiJson("/api/recipes", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: fgProduct.id,
            name: `Resep Artisan Croissant ${stamp}`,
            yieldQuantity: 10,
            notes: "Laminasi 3 lipatan",
            items: [
              { ingredientId: rmFlour.id, quantity: 500, unit: "gram", notes: "Diayak" },
              { ingredientId: rmButter.id, quantity: 250 }, // unit otomatis diisi 'gram'
            ],
          },
        });
        assert.equal(res.status, 201, res.body.message);
        createdRecipe = res.body.data as RecipeData;
        createdRecipeIds.push(createdRecipe.id);

        assert.match(createdRecipe.code, /^RCP-\d{8}-[A-F0-9]{6}$/);
        assert.equal(createdRecipe.version, 1);
        assert.equal(createdRecipe.isActive, true);
        assert.equal(createdRecipe.itemsCount, 2);
        assert.equal(createdRecipe.estimatedBatchCost, 60000);
        assert.equal(createdRecipe.estimatedUnitHpp, 6000);
        assert.equal(createdRecipe.estimatedMarginPerUnit, 19000);
        assert.equal(createdRecipe.estimatedMarginPercent, 76);
        // flour: floor(5000/500)=10, butter: floor(1500/250)=6 -> min = 6 batches
        assert.equal(createdRecipe.maxProducibleBatches, 6);
        assert.equal(createdRecipe.costCoverage, "COMPLETE");
        assert.equal(createdRecipe.missingCostItemsCount, 0);
        assert.ok(
          createdRecipe.items.every(
            (it) => it.unit === "gram" && it.costSource === "PRODUCT_COST_PRICE",
          ),
        );

        // Duplikat resep untuk produk yang sama -> 409
        const dup = await apiJson("/api/recipes", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: fgProduct.id,
            name: "Resep Duplikat",
            yieldQuantity: 5,
            items: [{ ingredientId: rmFlour.id, quantity: 200 }],
          },
        });
        assert.equal(dup.status, 409);
      },
    );

    // 6. List, search, detail & lookup by-product
    await recordAsync(
      "GET /api/recipes, filter pencarian, detail /:id, & /by-product/:productId bekerja akurat",
      async () => {
        assert.ok(createdRecipe);

        const list = await apiJson(
          `/api/recipes?q=${encodeURIComponent(createdRecipe.code)}&isActive=true`,
          { token: adminLogin.token },
        );
        assert.equal(list.status, 200);
        const rows = list.body.data as RecipeData[];
        assert.equal(rows.length, 1);
        assert.equal(rows[0].id, createdRecipe.id);

        const detail = await apiJson(`/api/recipes/${createdRecipe.id}`, {
          token: adminLogin.token,
        });
        assert.equal(detail.status, 200);
        assert.equal((detail.body.data as RecipeData).code, createdRecipe.code);

        const byProduct = await apiJson(
          `/api/recipes/by-product/${fgProduct.id}`,
          { token: adminLogin.token },
        );
        assert.equal(byProduct.status, 200);
        assert.equal((byProduct.body.data as RecipeData).id, createdRecipe.id);
      },
    );

    // 7. Update resep menaikkan versi (v1 -> v2), memperbarui HPP, & menolak penggantian productId
    await recordAsync(
      "PUT /api/recipes/:id menaikkan version (v1 -> v2), menghitung ulang HPP, & menolak ubah productId",
      async () => {
        assert.ok(createdRecipe);

        const badSwitch = await apiJson(`/api/recipes/${createdRecipe.id}`, {
          method: "PUT",
          token: adminLogin.token,
          body: {
            productId: otherFg.id,
            name: "Ganti Produk",
            yieldQuantity: 10,
            items: [{ ingredientId: rmFlour.id, quantity: 500 }],
          },
        });
        assert.equal(badSwitch.status, 400);

        // Update: 600g tepung (Rp12.000) + 300g mentega (Rp60.000) = Rp72.000 / 12 pcs = Rp6.000/pcs
        const upd = await apiJson(`/api/recipes/${createdRecipe.id}`, {
          method: "PUT",
          token: adminLogin.token,
          body: {
            name: `Resep Artisan Croissant Rev ${stamp}`,
            yieldQuantity: 12,
            notes: "Resep revisi versi 2",
            items: [
              { ingredientId: rmFlour.id, quantity: 600, unit: "gram" },
              { ingredientId: rmButter.id, quantity: 300, unit: "gram" },
            ],
          },
        });
        assert.equal(upd.status, 200, upd.body.message);
        const updated = upd.body.data as RecipeData;
        assert.equal(updated.version, 2);
        assert.equal(updated.yieldQuantity, 12);
        assert.equal(updated.estimatedBatchCost, 72000);
        assert.equal(updated.estimatedUnitHpp, 6000);
        // butter: floor(1500/300)=5 -> min = 5
        assert.equal(updated.maxProducibleBatches, 5);
      },
    );

    // 8. Nonaktifkan & aktifkan kembali resep
    await recordAsync(
      "PATCH /api/recipes/:id/status menonaktifkan & mengaktifkan kembali resep dengan filter akurat",
      async () => {
        assert.ok(createdRecipe);

        const deact = await apiJson(`/api/recipes/${createdRecipe.id}/status`, {
          method: "PATCH",
          token: adminLogin.token,
          body: { isActive: false },
        });
        assert.equal(deact.status, 200);
        assert.equal((deact.body.data as RecipeData).isActive, false);

        const inactiveList = await apiJson(
          `/api/recipes?isActive=false&q=${encodeURIComponent(createdRecipe.code)}`,
          { token: adminLogin.token },
        );
        assert.equal(inactiveList.status, 200);
        assert.equal((inactiveList.body.data as RecipeData[]).length, 1);

        const react = await apiJson(`/api/recipes/${createdRecipe.id}/status`, {
          method: "PATCH",
          token: adminLogin.token,
          body: { isActive: true },
        });
        assert.equal(react.status, 200);
        assert.equal((react.body.data as RecipeData).isActive, true);
      },
    );

    // 9. Proteksi produk & bahan baku yang sedang dipakai resep
    await recordAsync(
      "Produk jadi & bahan baku berelasi resep ditolak dihapus (409) & ditolak diubah productType (409)",
      async () => {
        const delFg = await apiJson(`/api/products/${fgProduct.id}`, {
          method: "DELETE",
          token: adminLogin.token,
        });
        assert.equal(delFg.status, 409);

        const delRm = await apiJson(`/api/products/${rmFlour.id}`, {
          method: "DELETE",
          token: adminLogin.token,
        });
        assert.equal(delRm.status, 409);

        const switchFgToRm = await apiJson(`/api/products/${fgProduct.id}`, {
          method: "PUT",
          token: adminLogin.token,
          body: {
            name: fgProduct.name,
            sku: fgProduct.sku,
            productType: "RAW_MATERIAL",
            categoryId: category.id,
            unit: "pcs",
            costPrice: 10000,
            sellingPrice: 0,
            stock: 10,
            minStock: 2,
            isActive: true,
          },
        });
        assert.equal(switchFgToRm.status, 409);

        const switchRmToFg = await apiJson(`/api/products/${rmFlour.id}`, {
          method: "PUT",
          token: adminLogin.token,
          body: {
            name: rmFlour.name,
            sku: rmFlour.sku,
            productType: "FINISHED_GOOD",
            categoryId: category.id,
            unit: "gram",
            costPrice: 20,
            sellingPrice: 5000,
            stock: 5000,
            minStock: 1000,
            isActive: true,
          },
        });
        assert.equal(switchRmToFg.status, 409);
      },
    );

    // 10. Prioritas sumber harga LATEST_PURCHASE & penanganan bahan baku tanpa harga (PARTIAL / UNAVAILABLE)
    await recordAsync(
      "Penanganan harga bahan belum tersedia (UNAVAILABLE / PARTIAL) & prioritas LATEST_PURCHASE setelah penerimaan PO bekerja akurat",
      async () => {
        assert.ok(createdRecipe);

        // 10a. Buat bahan baku tanpa harga modal (costPrice = 0, belum ada pembelian)
        const rmNoPrice = await createTestProduct({
          name: `QA83 Garam Tanpa Harga ${stamp}`,
          sku: `QA83-NOPRICE-${stamp}`,
          productType: "RAW_MATERIAL",
          unit: "gram",
          costPrice: 0,
          sellingPrice: 0,
          stock: 1000,
          minStock: 100,
          isActive: true,
        });

        // Resep dengan 1 bahan tanpa harga saja -> UNAVAILABLE
        const unavailRes = await apiJson("/api/recipes", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: otherFg.id,
            name: `Resep Tanpa Harga ${stamp}`,
            yieldQuantity: 5,
            items: [{ ingredientId: rmNoPrice.id, quantity: 10, unit: "gram" }],
          },
        });
        assert.equal(unavailRes.status, 201, unavailRes.body.message);
        const unavailRecipe = unavailRes.body.data as RecipeData;
        createdRecipeIds.push(unavailRecipe.id);
        assert.equal(unavailRecipe.costCoverage, "UNAVAILABLE");
        assert.equal(unavailRecipe.missingCostItemsCount, 1);
        assert.equal(unavailRecipe.estimatedBatchCost, 0);
        assert.equal(unavailRecipe.estimatedUnitHpp, 0);
        assert.equal(unavailRecipe.items[0].costSource, "UNAVAILABLE");

        // Update resep campuran (1 bahan berharga + 1 bahan tanpa harga) -> PARTIAL
        const partialRes = await apiJson(`/api/recipes/${unavailRecipe.id}`, {
          method: "PUT",
          token: adminLogin.token,
          body: {
            name: `Resep Parsial Harga ${stamp}`,
            yieldQuantity: 5,
            items: [
              { ingredientId: rmFlour.id, quantity: 100, unit: "gram" },
              { ingredientId: rmNoPrice.id, quantity: 10, unit: "gram" },
            ],
          },
        });
        assert.equal(partialRes.status, 200, partialRes.body.message);
        const partialRecipe = partialRes.body.data as RecipeData;
        assert.equal(partialRecipe.costCoverage, "PARTIAL");
        assert.equal(partialRecipe.missingCostItemsCount, 1);
        assert.equal(partialRecipe.estimatedBatchCost, 2000); // 100 * Rp 20

        // 10b. Terima PO bahan baku rmFlour dengan unitCost baru Rp 25/gram -> harus memprioritaskan LATEST_PURCHASE
        const poCreate = await apiJson("/api/purchases", {
          method: "POST",
          token: adminLogin.token,
          body: {
            supplierId: supplier.id,
            status: "ORDERED",
            items: [
              {
                productId: rmFlour.id,
                orderedQuantity: 500,
                unitCost: 25,
              },
            ],
          },
        });
        assert.equal(poCreate.status, 201, poCreate.body.message);
        const poData = poCreate.body.data as {
          id: string;
          items: Array<{ id: string; productId: string }>;
        };
        createdPurchaseIds.push(poData.id);

        const recvRes = await apiJson(`/api/purchases/${poData.id}/receive`, {
          method: "POST",
          token: adminLogin.token,
          body: {
            items: [
              {
                purchaseItemId: poData.items[0].id,
                quantityReceived: 500,
              },
            ],
          },
        });
        assert.equal(recvRes.status, 201, recvRes.body.message);

        // Cek ulang detail createdRecipe (v2: 600g tepung * Rp25 = Rp15.000 + 300g mentega * Rp200 = Rp60.000 -> Rp75.000 / 12 = Rp6.250)
        const afterPoDetail = await apiJson(`/api/recipes/${createdRecipe.id}`, {
          token: adminLogin.token,
        });
        assert.equal(afterPoDetail.status, 200);
        const updatedCostRecipe = afterPoDetail.body.data as RecipeData;
        const flourItem = updatedCostRecipe.items.find(
          (it) => it.ingredientId === rmFlour.id,
        );
        const butterItem = updatedCostRecipe.items.find(
          (it) => it.ingredientId === rmButter.id,
        );
        assert.ok(flourItem && butterItem);
        assert.equal(flourItem.costSource, "LATEST_PURCHASE");
        assert.equal(flourItem.estimatedUnitCost, 25);
        assert.equal(flourItem.estimatedLineCost, 15000);
        assert.equal(butterItem.costSource, "PRODUCT_COST_PRICE");
        assert.equal(butterItem.estimatedUnitCost, 200);
        assert.equal(updatedCostRecipe.costCoverage, "COMPLETE");
        assert.equal(updatedCostRecipe.estimatedBatchCost, 75000);
        assert.equal(updatedCostRecipe.estimatedUnitHpp, 6250);
      },
    );

    // 11. Hapus resep tanpa riwayat produksi & verifikasi ActivityLog tercatat lengkap
    await recordAsync(
      "DELETE /api/recipes/:id berhasil untuk resep tanpa riwayat produksi & seluruh ActivityLog tercatat",
      async () => {
        assert.ok(createdRecipe);

        const del = await apiJson(`/api/recipes/${createdRecipe.id}`, {
          method: "DELETE",
          token: adminLogin.token,
        });
        assert.equal(del.status, 200, del.body.message);

        const afterGet = await apiJson(`/api/recipes/${createdRecipe.id}`, {
          token: adminLogin.token,
        });
        assert.equal(afterGet.status, 404);

        const logs = await prisma.activityLog.findMany({
          where: { entity: "recipe", entityId: createdRecipe.id },
          select: { action: true },
        });
        const actions = new Set(logs.map((l) => l.action));
        assert.ok(actions.has("CREATE_RECIPE"));
        assert.ok(actions.has("UPDATE_RECIPE"));
        assert.ok(actions.has("DEACTIVATE_RECIPE"));
        assert.ok(actions.has("ACTIVATE_RECIPE"));
        assert.ok(actions.has("DELETE_RECIPE"));
      },
    );
  } finally {
    if (createdRecipeIds.length > 0) {
      await prisma.activityLog.deleteMany({
        where: { entity: "recipe", entityId: { in: createdRecipeIds } },
      });
      await prisma.recipe.deleteMany({
        where: { id: { in: createdRecipeIds } },
      });
    }
    if (createdPurchaseIds.length > 0) {
      await prisma.activityLog.deleteMany({
        where: { entity: "purchase", entityId: { in: createdPurchaseIds } },
      });
      await prisma.purchaseReceiptItem.deleteMany({
        where: { receipt: { purchaseId: { in: createdPurchaseIds } } },
      });
      await prisma.purchaseReceipt.deleteMany({
        where: { purchaseId: { in: createdPurchaseIds } },
      });
      await prisma.purchasePayment.deleteMany({
        where: { purchaseId: { in: createdPurchaseIds } },
      });
      await prisma.purchaseItem.deleteMany({
        where: { purchaseId: { in: createdPurchaseIds } },
      });
      await prisma.purchase.deleteMany({
        where: { id: { in: createdPurchaseIds } },
      });
    }
    if (createdProductIds.length > 0) {
      await prisma.activityLog.deleteMany({
        where: { entity: "product", entityId: { in: createdProductIds } },
      });
      await prisma.stockMovement.deleteMany({
        where: { productId: { in: createdProductIds } },
      });
      await prisma.product.deleteMany({
        where: { id: { in: createdProductIds } },
      });
    }
    await disconnectBakeryPrisma();
  }

  console.log(
    `\nRingkasan Stage 8.3: ${passed} PASS, ${failed} FAIL (Total ${passed + failed})`,
  );

  if (failed > 0) {
    console.error("\nDaftar kegagalan:");
    for (const item of failures) {
      console.error(`- ${item}`);
    }
    process.exit(1);
  }
}

void main().catch(async (err) => {
  console.error(err);
  await disconnectBakeryPrisma().catch(() => undefined);
  process.exit(1);
});
