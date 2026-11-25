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
  createProductionSchema,
  listProductionsQuerySchema,
  previewProductionQuerySchema,
} from "../src/modules/productions/production.schema.js";

/**
 * Integration Test Tahap 8.4 — Production Management, Stock Atomicity,
 * Row-Level Locking (FOR UPDATE), Idempotency, Concurrency & Immutability
 * GANZU BAKERY POS.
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

interface ProductionData {
  id: string;
  productionNumber: string;
  recipeId: string;
  recipeCode: string;
  recipeVersion: number;
  recipeNameSnapshot: string;
  productId: string;
  batchCount: number;
  yieldPerBatch: number;
  producedQuantity: number;
  addToFinishedStock: boolean;
  finishedStockBefore: number | null;
  finishedStockAfter: number | null;
  totalIngredientCost: number;
  unitProductionCost: number;
  ingredients: Array<{
    ingredientId: string;
    quantityPerBatch: number;
    totalQuantityUsed: number;
    unitCostSnapshot: number;
    costSource: string;
    totalCost: number;
    stockBefore: number;
    stockAfter: number;
  }>;
}

interface PreviewData {
  canProduce: boolean;
  blockers: string[];
  recipe: { id: string; code: string } | null;
  batchCount: number;
  producedQuantity: number;
  costCoverage: string;
  estimatedTotalIngredientCost: number;
  estimatedUnitProductionCost: number;
}

async function main() {
  await assertTestBackendReady(baseUrl);
  console.log(
    "\n=== INTEGRATION TEST TAHAP 8.4: PRODUCTION MANAGEMENT & CONCURRENCY ===\n",
  );

  // 1. Zod unit validation
  recordSync(
    "Validasi Zod production.schema (batchCount/targetQuantity wajib, bilangan bulat positif, format tanggal)",
    () => {
      assert.equal(
        createProductionSchema.safeParse({ productId: "prod-1" }).success,
        false,
      );
      assert.equal(
        createProductionSchema.safeParse({
          productId: "prod-1",
          batchCount: 0,
        }).success,
        false,
      );
      assert.equal(
        createProductionSchema.safeParse({
          productId: "prod-1",
          batchCount: 1.5,
        }).success,
        false,
      );
      assert.equal(
        previewProductionQuerySchema.safeParse({
          productId: "prod-1",
          batchCount: 2,
        }).success,
        true,
      );
      assert.equal(
        listProductionsQuerySchema.safeParse({ startDate: "2026/11/18" })
          .success,
        false,
      );
      const valid = createProductionSchema.parse({
        productId: "prod-1",
        batchCount: 2,
      });
      assert.equal(valid.addToFinishedStock, true);
    },
  );

  if (!bakeryReady || !adminPassword || !cashierPassword) {
    throw new Error("Konfigurasi testing DB atau kredensial seed belum lengkap.");
  }

  // 2. Endpoint discovery, Auth (401), RBAC (403) & Immutability (no DELETE)
  await recordAsync(
    "GET / menampilkan /api/productions, tanpa login ditolak (401), & DELETE tidak tersedia (404)",
    async () => {
      const root = await apiJson("/");
      assert.equal(root.status, 200);
      assert.equal(
        (root.body.data as Record<string, unknown>).productions,
        "/api/productions",
      );

      assert.equal((await apiJson("/api/productions")).status, 401);
      assert.equal(
        (await apiJson("/api/productions", { method: "POST", body: {} })).status,
        401,
      );
    },
  );

  const adminLogin = await loginCookie(adminEmail, adminPassword);
  assert.equal(adminLogin.status, 200);
  assert.ok(adminLogin.token);

  const cashierLogin = await loginCookie(cashierEmail, cashierPassword);
  assert.equal(cashierLogin.status, 200);
  assert.ok(cashierLogin.token);

  await recordAsync(
    "RBAC Kasir ditolak (403) pada seluruh endpoint /api/productions & endpoint DELETE tidak ada (404)",
    async () => {
      assert.equal(
        (await apiJson("/api/productions", { token: cashierLogin.token }))
          .status,
        403,
      );
      assert.equal(
        (
          await apiJson("/api/productions/preview?productId=x&batchCount=1", {
            token: cashierLogin.token,
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await apiJson("/api/productions", {
            method: "POST",
            token: cashierLogin.token,
            body: { productId: "x", batchCount: 1 },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await apiJson("/api/productions/nonexistent", {
            method: "DELETE",
            token: adminLogin.token,
          })
        ).status,
        404,
      );
    },
  );

  const prisma = getBakeryPrisma();
  const stamp = Date.now().toString().slice(-6);
  const createdProductIds: string[] = [];
  const createdRecipeIds: string[] = [];
  const createdProductionIds: string[] = [];
  const createdPurchaseIds: string[] = [];

  try {
    const [category, supplier, adminUser] = await Promise.all([
      prisma.category.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.supplier.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: "asc" },
      }),
      prisma.user.findUnique({ where: { email: adminEmail } }),
    ]);
    assert.ok(category && supplier && adminUser);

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

    const fgMain = await createTestProduct({
      name: `QA84 Sourdough Croissant ${stamp}`,
      sku: `QA84-FG1-${stamp}`,
      productType: "FINISHED_GOOD",
      unit: "pcs",
      costPrice: 10000,
      sellingPrice: 26000,
      stock: 5,
      minStock: 2,
      isActive: true,
    });

    const fgNoRecipe = await createTestProduct({
      name: `QA84 Produk Tanpa Resep ${stamp}`,
      sku: `QA84-FG2-${stamp}`,
      productType: "FINISHED_GOOD",
      unit: "pcs",
      costPrice: 8000,
      sellingPrice: 18000,
      stock: 4,
      minStock: 1,
      isActive: true,
    });

    const fgIncomplete = await createTestProduct({
      name: `QA84 Resep Tidak Lengkap ${stamp}`,
      sku: `QA84-FG3-${stamp}`,
      productType: "FINISHED_GOOD",
      unit: "pcs",
      costPrice: 8000,
      sellingPrice: 18000,
      stock: 2,
      minStock: 1,
      isActive: true,
    });

    const fgNoPrice = await createTestProduct({
      name: `QA84 Resep Tanpa Harga Bahan ${stamp}`,
      sku: `QA84-FG4-${stamp}`,
      productType: "FINISHED_GOOD",
      unit: "pcs",
      costPrice: 8000,
      sellingPrice: 18000,
      stock: 2,
      minStock: 1,
      isActive: true,
    });

    const rmFlour = await createTestProduct({
      name: `QA84 Tepung Terigu ${stamp}`,
      sku: `QA84-FLR-${stamp}`,
      productType: "RAW_MATERIAL",
      unit: "gram",
      costPrice: 20,
      sellingPrice: 0,
      stock: 3000,
      minStock: 500,
      isActive: true,
    });

    const rmButter = await createTestProduct({
      name: `QA84 Mentega Unsalted ${stamp}`,
      sku: `QA84-BTR-${stamp}`,
      productType: "RAW_MATERIAL",
      unit: "gram",
      costPrice: 200,
      sellingPrice: 0,
      stock: 1500,
      minStock: 300,
      isActive: true,
    });

    const rmZeroCost = await createTestProduct({
      name: `QA84 Garam Tanpa Harga ${stamp}`,
      sku: `QA84-ZERO-${stamp}`,
      productType: "RAW_MATERIAL",
      unit: "gram",
      costPrice: 0,
      sellingPrice: 0,
      stock: 1000,
      minStock: 100,
      isActive: true,
    });

    // Buat resep utama untuk fgMain (1 batch = 10 pcs, butuh 500g flour + 250g butter)
    const mainRecipeRes = await apiJson("/api/recipes", {
      method: "POST",
      token: adminLogin.token,
      body: {
        productId: fgMain.id,
        name: `Resep ${fgMain.name}`,
        yieldQuantity: 10,
        items: [
          { ingredientId: rmFlour.id, quantity: 500, unit: "gram" },
          { ingredientId: rmButter.id, quantity: 250, unit: "gram" },
        ],
      },
    });
    assert.equal(mainRecipeRes.status, 201, mainRecipeRes.body.message);
    const mainRecipe = mainRecipeRes.body.data as { id: string; code: string };
    createdRecipeIds.push(mainRecipe.id);

    // Buat resep tidak lengkap (0 items) langsung di DB testing untuk menguji proteksi resep tidak lengkap
    const emptyRecipe = await prisma.recipe.create({
      data: {
        code: `RCP-QA84EMPTY-${stamp}`,
        productId: fgIncomplete.id,
        name: "Resep Kosong QA84",
        yieldQuantity: 10,
        version: 1,
        isActive: true,
        createdBy: adminUser.id,
      },
    });
    createdRecipeIds.push(emptyRecipe.id);

    // Buat resep dengan bahan baku tanpa harga (costPrice = 0, tanpa PO)
    const noPriceRecipeRes = await apiJson("/api/recipes", {
      method: "POST",
      token: adminLogin.token,
      body: {
        productId: fgNoPrice.id,
        name: `Resep Tanpa Harga ${stamp}`,
        yieldQuantity: 10,
        items: [
          { ingredientId: rmFlour.id, quantity: 100, unit: "gram" },
          { ingredientId: rmZeroCost.id, quantity: 20, unit: "gram" },
        ],
      },
    });
    assert.equal(noPriceRecipeRes.status, 201, noPriceRecipeRes.body.message);
    createdRecipeIds.push((noPriceRecipeRes.body.data as { id: string }).id);

    // 4. Produk tanpa resep, resep tidak lengkap, & harga bahan tidak tersedia
    await recordAsync(
      "Menolak produk tanpa resep, resep tidak lengkap (0 bahan), & bahan tanpa harga (preview & POST 400)",
      async () => {
        // 4a. Produk tanpa resep
        const prevNoRec = await apiJson(
          `/api/productions/preview?productId=${fgNoRecipe.id}&batchCount=1`,
          { token: adminLogin.token },
        );
        assert.equal(prevNoRec.status, 200);
        const noRecData = prevNoRec.body.data as PreviewData;
        assert.equal(noRecData.canProduce, false);
        assert.equal(noRecData.recipe, null);

        const postNoRec = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: { productId: fgNoRecipe.id, batchCount: 1 },
        });
        assert.equal(postNoRec.status, 400);

        // 4b. Resep tidak lengkap (0 items)
        const prevEmpty = await apiJson(
          `/api/productions/preview?productId=${fgIncomplete.id}&batchCount=1`,
          { token: adminLogin.token },
        );
        assert.equal(prevEmpty.status, 200);
        assert.equal((prevEmpty.body.data as PreviewData).canProduce, false);

        const postEmpty = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: { productId: fgIncomplete.id, batchCount: 1 },
        });
        assert.equal(postEmpty.status, 400);

        // 4c. Harga bahan tidak tersedia (costPrice = 0 & tanpa pembelian)
        const prevNoPrice = await apiJson(
          `/api/productions/preview?productId=${fgNoPrice.id}&batchCount=1`,
          { token: adminLogin.token },
        );
        assert.equal(prevNoPrice.status, 200);
        const noPricePrevData = prevNoPrice.body.data as PreviewData;
        assert.equal(noPricePrevData.canProduce, false);
        assert.equal(noPricePrevData.costCoverage, "PARTIAL");

        const flourBefore = (
          await prisma.product.findUniqueOrThrow({ where: { id: rmFlour.id } })
        ).stock;
        const postNoPrice = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: { productId: fgNoPrice.id, batchCount: 1 },
        });
        assert.equal(postNoPrice.status, 400);
        assert.match(postNoPrice.body.message ?? "", /harga/i);
        const flourAfter = (
          await prisma.product.findUniqueOrThrow({ where: { id: rmFlour.id } })
        ).stock;
        assert.equal(flourAfter, flourBefore, "Stok tidak boleh berkurang saat harga bahan belum tersedia");
      },
    );

    // 5. Stok bahan tidak cukup -> ditolak 400 & seluruh stok (bahan #1, bahan #2, produk jadi) utuh
    await recordAsync(
      "Stok bahan baku tidak cukup (mis. 7 batch butuh 1.750g mentega, tersedia 1.500g) ditolak 400 & 0 perubahan stok",
      async () => {
        const [fBefore, bBefore, fgBefore, prodCountBefore] = await Promise.all([
          prisma.product.findUniqueOrThrow({ where: { id: rmFlour.id } }),
          prisma.product.findUniqueOrThrow({ where: { id: rmButter.id } }),
          prisma.product.findUniqueOrThrow({ where: { id: fgMain.id } }),
          prisma.production.count(),
        ]);

        // 7 batch: tepung butuh 3500 (>3000) & mentega butuh 1750 (>1500)
        // Uji juga kasus 6 batch di mana tepung cukup (3000<=3000) tapi mentega kurang jika kita set sementara,
        // atau 7 batch: langsung cek 1 bahan cukup (flour 6 batch = 3000) vs butter 1500:
        // Buat 10 batch -> jelas kurang
        const prevShort = await apiJson(
          `/api/productions/preview?productId=${fgMain.id}&batchCount=7`,
          { token: adminLogin.token },
        );
        assert.equal(prevShort.status, 200);
        assert.equal((prevShort.body.data as PreviewData).canProduce, false);

        const postShort = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: { productId: fgMain.id, batchCount: 7 },
        });
        assert.equal(postShort.status, 400);
        assert.match(postShort.body.message ?? "", /tidak mencukupi/i);

        const [fAfter, bAfter, fgAfter, prodCountAfter] = await Promise.all([
          prisma.product.findUniqueOrThrow({ where: { id: rmFlour.id } }),
          prisma.product.findUniqueOrThrow({ where: { id: rmButter.id } }),
          prisma.product.findUniqueOrThrow({ where: { id: fgMain.id } }),
          prisma.production.count(),
        ]);

        assert.equal(fAfter.stock, fBefore.stock);
        assert.equal(bAfter.stock, bBefore.stock);
        assert.equal(fgAfter.stock, fgBefore.stock);
        assert.equal(prodCountAfter, prodCountBefore);
      },
    );

    // 6. Terima PO untuk rmFlour (unitCost Rp 25/gram) -> uji produksi sukses, stok, snapshot, StockMovement, ActivityLog, & RBAC stok Kasir
    let firstProduction: ProductionData | null = null;
    await recordAsync(
      "Produksi berhasil (2 batch = 20 pcs): bahan berkurang, produk jadi bertambah, HPP snapshot akurat (LATEST_PURCHASE + PRODUCT_COST_PRICE), StockMovement & ActivityLog tercatat",
      async () => {
        // Terima PO 500g tepung @ Rp 25/gram (stok tepung 3000 -> 3500)
        const poRes = await apiJson("/api/purchases", {
          method: "POST",
          token: adminLogin.token,
          body: {
            supplierId: supplier.id,
            status: "ORDERED",
            items: [{ productId: rmFlour.id, orderedQuantity: 500, unitCost: 25 }],
          },
        });
        assert.equal(poRes.status, 201, poRes.body.message);
        const po = poRes.body.data as { id: string; items: Array<{ id: string }> };
        createdPurchaseIds.push(po.id);

        const recvRes = await apiJson(`/api/purchases/${po.id}/receive`, {
          method: "POST",
          token: adminLogin.token,
          body: {
            items: [{ purchaseItemId: po.items[0].id, quantityReceived: 500 }],
          },
        });
        assert.equal(recvRes.status, 201, recvRes.body.message);

        // Produksi 2 batch = 20 pcs (addToFinishedStock = true)
        // Kebutuhan: tepung 1000g * Rp25 = Rp25.000 (LATEST_PURCHASE) + mentega 500g * Rp200 = Rp100.000 (PRODUCT_COST_PRICE)
        // Total biaya = Rp125.000, HPP/pcs = Rp6.250
        const prodRes = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: fgMain.id,
            batchCount: 2,
            addToFinishedStock: true,
            idempotencyKey: `qa84-prod-main-${stamp}`,
            notes: "Batch pagi QA84",
          },
        });
        assert.equal(prodRes.status, 201, prodRes.body.message);
        firstProduction = prodRes.body.data as ProductionData;
        createdProductionIds.push(firstProduction.id);

        assert.match(firstProduction.productionNumber, /^PRD-\d{8}-[A-F0-9]{6}$/);
        assert.equal(firstProduction.batchCount, 2);
        assert.equal(firstProduction.yieldPerBatch, 10);
        assert.equal(firstProduction.producedQuantity, 20);
        assert.equal(firstProduction.finishedStockBefore, 5);
        assert.equal(firstProduction.finishedStockAfter, 25);
        assert.equal(firstProduction.totalIngredientCost, 125000);
        assert.equal(firstProduction.unitProductionCost, 6250);

        const flourSnap = firstProduction.ingredients.find(
          (i) => i.ingredientId === rmFlour.id,
        );
        const butterSnap = firstProduction.ingredients.find(
          (i) => i.ingredientId === rmButter.id,
        );
        assert.ok(flourSnap && butterSnap);
        assert.equal(flourSnap.costSource, "LATEST_PURCHASE");
        assert.equal(flourSnap.unitCostSnapshot, 25);
        assert.equal(flourSnap.totalQuantityUsed, 1000);
        assert.equal(flourSnap.stockBefore, 3500);
        assert.equal(flourSnap.stockAfter, 2500);
        assert.equal(butterSnap.costSource, "PRODUCT_COST_PRICE");
        assert.equal(butterSnap.unitCostSnapshot, 200);
        assert.equal(butterSnap.totalQuantityUsed, 500);
        assert.equal(butterSnap.stockBefore, 1500);
        assert.equal(butterSnap.stockAfter, 1000);

        // Verifikasi stok aktual di DB
        const [fDb, bDb, fgDb] = await Promise.all([
          prisma.product.findUniqueOrThrow({ where: { id: rmFlour.id } }),
          prisma.product.findUniqueOrThrow({ where: { id: rmButter.id } }),
          prisma.product.findUniqueOrThrow({ where: { id: fgMain.id } }),
        ]);
        assert.equal(fDb.stock, 2500);
        assert.equal(bDb.stock, 1000);
        assert.equal(fgDb.stock, 25);

        // Verifikasi StockMovement (2 OUT bahan + 1 IN produk jadi)
        const movements = await prisma.stockMovement.findMany({
          where: { referenceType: "PRODUCTION", referenceId: firstProduction.id },
        });
        assert.equal(movements.length, 3);
        assert.equal(movements.filter((m) => m.type === "OUT").length, 2);
        assert.equal(movements.filter((m) => m.type === "IN").length, 1);

        // Verifikasi ActivityLog CREATE_PRODUCTION
        const log = await prisma.activityLog.findFirst({
          where: {
            entity: "production",
            entityId: firstProduction.id,
            action: "CREATE_PRODUCTION",
          },
        });
        assert.ok(log, "ActivityLog CREATE_PRODUCTION wajib tercatat");

        // Verifikasi Kasir dapat melihat stok produk jadi terbaru tanpa costPrice
        const cashierProd = await apiJson(`/api/products/${fgMain.id}`, {
          token: cashierLogin.token,
        });
        assert.equal(cashierProd.status, 200);
        const cpData = cashierProd.body.data as {
          stock: number;
          costPrice: number | null;
        };
        assert.equal(cpData.stock, 25);
        assert.equal(cpData.costPrice, null);

        // Verifikasi resep dengan riwayat produksi tidak dapat dihapus (409)
        const delRec = await apiJson(`/api/recipes/${mainRecipe.id}`, {
          method: "DELETE",
          token: adminLogin.token,
        });
        assert.equal(delRec.status, 409);
      },
    );

    // 7. Immutability snapshot saat resep diubah + addToFinishedStock=false + targetQuantity kelipatan
    await recordAsync(
      "Snapshot produksi tetap immutable setelah resep diperbarui & addToFinishedStock=false tidak menambah stok produk jadi",
      async () => {
        assert.ok(firstProduction);

        // Target quantity bukan kelipatan yield (10) -> 400
        const badTarget = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: { productId: fgMain.id, targetQuantity: 15 },
        });
        assert.equal(badTarget.status, 400);

        // Produksi 10 pcs (1 batch) dengan addToFinishedStock = false -> stok fgMain tetap 25
        const noAddRes = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: fgMain.id,
            targetQuantity: 10,
            addToFinishedStock: false,
            idempotencyKey: `qa84-noadd-${stamp}`,
          },
        });
        assert.equal(noAddRes.status, 201, noAddRes.body.message);
        const noAddProd = noAddRes.body.data as ProductionData;
        createdProductionIds.push(noAddProd.id);
        assert.equal(noAddProd.addToFinishedStock, false);
        assert.equal(noAddProd.finishedStockBefore, null);
        assert.equal(noAddProd.finishedStockAfter, null);

        const fgDb = await prisma.product.findUniqueOrThrow({
          where: { id: fgMain.id },
        });
        assert.equal(fgDb.stock, 25, "addToFinishedStock=false tidak boleh menambah stok produk jadi");

        // Edit resep mainRecipe menjadi v2 -> snapshot produksi pertama (v1) tidak boleh berubah
        const updRec = await apiJson(`/api/recipes/${mainRecipe.id}`, {
          method: "PUT",
          token: adminLogin.token,
          body: {
            name: `Resep ${fgMain.name} V2`,
            yieldQuantity: 12,
            items: [
              { ingredientId: rmFlour.id, quantity: 600, unit: "gram" },
              { ingredientId: rmButter.id, quantity: 300, unit: "gram" },
            ],
          },
        });
        assert.equal(updRec.status, 200);

        const checkSnap = await apiJson(`/api/productions/${firstProduction.id}`, {
          token: adminLogin.token,
        });
        assert.equal(checkSnap.status, 200);
        const snap = checkSnap.body.data as ProductionData;
        assert.equal(snap.recipeVersion, 1);
        assert.equal(snap.yieldPerBatch, 10);
        assert.equal(snap.totalIngredientCost, 125000);
      },
    );

    // 8. Idempotency (sequential replay & parallel double-submit)
    await recordAsync(
      "Idempotency key mencegah produksi ganda pada replay sekuensial maupun klik ganda paralel (Promise.all)",
      async () => {
        const key = `qa84-idem-${stamp}`;
        const [fBefore, fgBefore] = await Promise.all([
          prisma.product.findUniqueOrThrow({ where: { id: rmFlour.id } }),
          prisma.product.findUniqueOrThrow({ where: { id: fgMain.id } }),
        ]);

        // Klik ganda paralel dengan idempotencyKey sama (resep kini v2: 600g flour, 300g butter -> 12 pcs)
        const [r1, r2] = await Promise.all([
          apiJson("/api/productions", {
            method: "POST",
            token: adminLogin.token,
            body: { productId: fgMain.id, batchCount: 1, idempotencyKey: key },
          }),
          apiJson("/api/productions", {
            method: "POST",
            token: adminLogin.token,
            body: { productId: fgMain.id, batchCount: 1, idempotencyKey: key },
          }),
        ]);

        const statuses = [r1.status, r2.status].sort();
        assert.deepEqual(statuses, [200, 201]);
        const p1 = r1.body.data as ProductionData;
        const p2 = r2.body.data as ProductionData;
        assert.equal(p1.id, p2.id);
        createdProductionIds.push(p1.id);

        // Replay sekuensial ketiga
        const r3 = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: { productId: fgMain.id, batchCount: 1, idempotencyKey: key },
        });
        assert.equal(r3.status, 200);
        assert.equal(r3.body.meta?.replayed, true);
        assert.equal((r3.body.data as ProductionData).id, p1.id);

        // Pastikan stok hanya terpotong 1x (600g) & produk jadi bertambah 1x (12 pcs)
        const [fAfter, fgAfter] = await Promise.all([
          prisma.product.findUniqueOrThrow({ where: { id: rmFlour.id } }),
          prisma.product.findUniqueOrThrow({ where: { id: fgMain.id } }),
        ]);
        assert.equal(fAfter.stock, fBefore.stock - 600);
        assert.equal(fgAfter.stock, fgBefore.stock + 12);
      },
    );

    // 9. Concurrent production dengan FOR UPDATE (3 paralel pada sisa stok cukup 1 batch -> tepat 1 sukses, 2 gagal, stok >= 0)
    await recordAsync(
      "Concurrent production (3 paralel pada stok cukup 1 batch): tepat 1 berhasil (201), 2 ditolak (400), stok akhir >= 0",
      async () => {
        // Set stok rmFlour tepat 700g (cukup untuk 1 batch v2 = 600g, sisa 100g) & rmButter 1000g (cukup 3 batch)
        await prisma.product.update({
          where: { id: rmFlour.id },
          data: { stock: 700 },
        });
        await prisma.product.update({
          where: { id: rmButter.id },
          data: { stock: 1000 },
        });
        const fgBefore = (
          await prisma.product.findUniqueOrThrow({ where: { id: fgMain.id } })
        ).stock;

        const results = await Promise.all([
          apiJson("/api/productions", {
            method: "POST",
            token: adminLogin.token,
            body: {
              productId: fgMain.id,
              batchCount: 1,
              idempotencyKey: `qa84-conc-1-${stamp}`,
            },
          }),
          apiJson("/api/productions", {
            method: "POST",
            token: adminLogin.token,
            body: {
              productId: fgMain.id,
              batchCount: 1,
              idempotencyKey: `qa84-conc-2-${stamp}`,
            },
          }),
          apiJson("/api/productions", {
            method: "POST",
            token: adminLogin.token,
            body: {
              productId: fgMain.id,
              batchCount: 1,
              idempotencyKey: `qa84-conc-3-${stamp}`,
            },
          }),
        ]);

        const okResults = results.filter((r) => r.status === 201);
        const failResults = results.filter((r) => r.status === 400);
        for (const r of okResults) {
          createdProductionIds.push((r.body.data as ProductionData).id);
        }

        assert.equal(okResults.length, 1, "Harus tepat 1 produksi yang berhasil");
        assert.equal(failResults.length, 2, "Harus tepat 2 produksi yang ditolak (400)");

        const [fAfter, bAfter, fgAfter] = await Promise.all([
          prisma.product.findUniqueOrThrow({ where: { id: rmFlour.id } }),
          prisma.product.findUniqueOrThrow({ where: { id: rmButter.id } }),
          prisma.product.findUniqueOrThrow({ where: { id: fgMain.id } }),
        ]);
        assert.equal(fAfter.stock, 100);
        assert.equal(bAfter.stock, 700);
        assert.equal(fgAfter.stock, fgBefore + 12);
      },
    );

    // 10. Verifikasi rollback atomik Prisma $transaction saat langkah tengah gagal
    await recordAsync(
      "Atomisitas transaksi & rollback: kegagalan di tengah transaksi membatalkan seluruh perubahan stok",
      async () => {
        const flourBefore = (
          await prisma.product.findUniqueOrThrow({ where: { id: rmFlour.id } })
        ).stock;

        let rolledBack = false;
        try {
          await prisma.$transaction(async (tx) => {
            await tx.product.update({
              where: { id: rmFlour.id },
              data: { stock: flourBefore - 50 },
            });
            // Paksa kegagalan constraint di tengah transaksi (batch_count = 0 melanggar CHECK > 0)
            await tx.production.create({
              data: {
                productionNumber: `PRD-ROLLBACK-${stamp}`,
                recipeId: mainRecipe.id,
                recipeVersion: 1,
                recipeNameSnapshot: "Rollback Test",
                productId: fgMain.id,
                productSku: fgMain.sku,
                productName: fgMain.name,
                productUnit: "pcs",
                batchCount: 0,
                yieldPerBatch: 10,
                producedQuantity: 0,
                addToFinishedStock: false,
                totalIngredientCost: 0,
                unitProductionCost: 0,
                createdBy: adminUser.id,
              },
            });
          });
        } catch {
          rolledBack = true;
        }

        assert.equal(rolledBack, true);
        const flourAfter = (
          await prisma.product.findUniqueOrThrow({ where: { id: rmFlour.id } })
        ).stock;
        assert.equal(
          flourAfter,
          flourBefore,
          "Stok bahan harus kembali utuh setelah rollback transaksi",
        );
      },
    );

    // 11. List riwayat produksi, filter produk/pencarian, & summary agregat
    await recordAsync(
      "GET /api/productions mendukung pencarian, filter productId, pagination, & ringkasan agregat akurat",
      async () => {
        const listRes = await apiJson(
          `/api/productions?productId=${fgMain.id}&page=1&pageSize=20`,
          { token: adminLogin.token },
        );
        assert.equal(listRes.status, 200);
        const rows = listRes.body.data as ProductionData[];
        assert.equal(rows.length, 4); // main(2b) + noAdd(1b) + idem(1b) + conc(1b)
        const summary = listRes.body.meta?.summary as {
          totalProductions: number;
          totalBatches: number;
          totalUnitsProduced: number;
        };
        assert.equal(summary.totalProductions, 4);
        assert.equal(summary.totalBatches, 5); // 2 + 1 + 1 + 1
        assert.equal(summary.totalUnitsProduced, 54); // 20 + 10 + 12 + 12
      },
    );
  } finally {
    // Cleanup berurutan sesuai FK ON DELETE RESTRICT pada BAKERY_TEST_DATABASE_URL
    if (createdProductionIds.length > 0) {
      await prisma.activityLog.deleteMany({
        where: { entity: "production", entityId: { in: createdProductionIds } },
      });
      await prisma.stockMovement.deleteMany({
        where: {
          referenceType: "PRODUCTION",
          referenceId: { in: createdProductionIds },
        },
      });
      await prisma.productionIngredient.deleteMany({
        where: { productionId: { in: createdProductionIds } },
      });
      await prisma.production.deleteMany({
        where: { id: { in: createdProductionIds } },
      });
    }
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
    `\nRingkasan Stage 8.4: ${passed} PASS, ${failed} FAIL (Total ${passed + failed})`,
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
