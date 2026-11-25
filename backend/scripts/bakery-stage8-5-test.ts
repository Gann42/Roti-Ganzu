import { assertTestBackendReady } from "./_bakery-test-env.js";

import assert from "node:assert/strict";

import "../src/config/env.js";
import {
  disconnectBakeryPrisma,
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
} from "../src/lib/bakery-prisma.js";
import { AUTH_COOKIE_NAME } from "../src/modules/auth/auth.cookies.js";

/**
 * Integration Test Tahap 8.5 — Production Costing & Profit Integration
 * GANZU BAKERY POS.
 *
 * Menguji: HPP aktual per batch/unit, perbandingan estimasi vs aktual,
 * perubahan harga bahan antarbatch, harga bahan tidak tersedia tanpa mengarang nilai,
 * integrasi HPP produksi -> SaleItem.costPriceSnapshot (tanpa mengubah Product.costPrice
 * maupun transaksi historis), laba kotor historis, & RBAC pada BAKERY_TEST_DATABASE_URL.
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

interface CostingReportData {
  summary: {
    totalProductions: number;
    totalBatches: number;
    totalUnitsProduced: number;
    totalProductionCost: number;
    weightedAvgUnitHpp: number | null;
    productsProducedCount: number;
    ingredientsWithPriceChangesCount: number;
    recipesWithIncompleteCostCount: number;
    highestCostProduct: {
      productId: string;
      productName: string;
      totalActualCost: number;
      actualAvgUnitHpp: number;
    } | null;
  };
  productComparisons: Array<{
    productId: string;
    totalActualCost: number;
    actualAvgUnitHpp: number;
    latestActualUnitHpp: number;
    earliestActualUnitHpp: number;
    unitHppTrendDelta: number | null;
    estimatedRecipeUnitHpp: number | null;
    variancePerUnit: number | null;
    recipeCostCoverage: string;
  }>;
  batchHistory: Array<{
    productionId: string;
    actualTotalCost: number;
    actualUnitHpp: number;
    previousBatchUnitHpp: number | null;
    deltaFromPreviousBatch: number | null;
  }>;
  ingredientPriceChanges: Array<{
    ingredientId: string;
    firstUnitCost: number;
    latestUnitCost: number;
    deltaAmount: number;
    deltaPercent: number | null;
    hasPriceChanged: boolean;
  }>;
  incompleteRecipes: Array<{
    recipeId: string;
    productId: string;
    costCoverage: string;
    missingIngredients: string[];
  }>;
}

async function main() {
  await assertTestBackendReady(baseUrl);
  console.log(
    "\n=== INTEGRATION TEST TAHAP 8.5: PRODUCTION COSTING & PROFIT INTEGRATION ===\n",
  );

  if (!bakeryReady || !adminPassword || !cashierPassword) {
    throw new Error("Konfigurasi testing DB atau kredensial seed belum lengkap.");
  }

  const adminLogin = await loginCookie(adminEmail, adminPassword);
  assert.equal(adminLogin.status, 200);
  assert.ok(adminLogin.token);

  const cashierLogin = await loginCookie(cashierEmail, cashierPassword);
  assert.equal(cashierLogin.status, 200);
  assert.ok(cashierLogin.token);

  // 1. Auth & RBAC pada endpoint /api/bakery-reports/production-costing
  await recordAsync(
    "Endpoint /api/bakery-reports/production-costing menolak unauthenticated (401), Kasir (403), & rentang tanggal terbalik (400)",
    async () => {
      assert.equal(
        (await apiJson("/api/bakery-reports/production-costing")).status,
        401,
      );
      assert.equal(
        (
          await apiJson("/api/bakery-reports/production-costing", {
            token: cashierLogin.token,
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await apiJson(
            "/api/bakery-reports/production-costing?preset=custom&startDate=2026-11-20&endDate=2026-11-10",
            { token: adminLogin.token },
          )
        ).status,
        400,
      );
    },
  );

  const prisma = getBakeryPrisma();
  const stamp = Date.now().toString().slice(-6);
  const createdProductIds: string[] = [];
  const createdRecipeIds: string[] = [];
  const createdProductionIds: string[] = [];
  const createdPurchaseIds: string[] = [];
  const createdSaleIds: string[] = [];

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
    assert.ok(category && supplier);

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

    const fgA = await createTestProduct({
      name: `QA85 Butter Croissant ${stamp}`,
      sku: `QA85-FGA-${stamp}`,
      productType: "FINISHED_GOOD",
      unit: "pcs",
      costPrice: 9000, // sengaja berbeda dari HPP produksi (6000 / 6500)
      sellingPrice: 25000,
      stock: 0,
      minStock: 2,
      isActive: true,
    });

    const fgB = await createTestProduct({
      name: `QA85 Soft Cookie ${stamp}`,
      sku: `QA85-FGB-${stamp}`,
      productType: "FINISHED_GOOD",
      unit: "pcs",
      costPrice: 5000,
      sellingPrice: 18000,
      stock: 0,
      minStock: 2,
      isActive: true,
    });

    const fgZeroCost = await createTestProduct({
      name: `QA85 Produk Modal Nol ${stamp}`,
      sku: `QA85-FG0-${stamp}`,
      productType: "FINISHED_GOOD",
      unit: "pcs",
      costPrice: 0,
      sellingPrice: 15000,
      stock: 5,
      minStock: 1,
      isActive: true,
    });

    const rmFlour = await createTestProduct({
      name: `QA85 Tepung Terigu ${stamp}`,
      sku: `QA85-FLR-${stamp}`,
      productType: "RAW_MATERIAL",
      unit: "gram",
      costPrice: 20, // awal Rp 20/gram
      sellingPrice: 0,
      stock: 5000,
      minStock: 500,
      isActive: true,
    });

    const rmButter = await createTestProduct({
      name: `QA85 Mentega Unsalted ${stamp}`,
      sku: `QA85-BTR-${stamp}`,
      productType: "RAW_MATERIAL",
      unit: "gram",
      costPrice: 200, // tetap Rp 200/gram
      sellingPrice: 0,
      stock: 3000,
      minStock: 300,
      isActive: true,
    });

    const rmNoCost = await createTestProduct({
      name: `QA85 Vanila Tanpa Harga ${stamp}`,
      sku: `QA85-VNL-${stamp}`,
      productType: "RAW_MATERIAL",
      unit: "ml",
      costPrice: 0,
      sellingPrice: 0,
      stock: 500,
      minStock: 50,
      isActive: true,
    });

    // Buat resep fgA (10 pcs/batch: 500g flour + 250g butter)
    const recARes = await apiJson("/api/recipes", {
      method: "POST",
      token: adminLogin.token,
      body: {
        productId: fgA.id,
        name: `Resep ${fgA.name}`,
        yieldQuantity: 10,
        items: [
          { ingredientId: rmFlour.id, quantity: 500, unit: "gram" },
          { ingredientId: rmButter.id, quantity: 250, unit: "gram" },
        ],
      },
    });
    assert.equal(recARes.status, 201, recARes.body.message);
    createdRecipeIds.push((recARes.body.data as { id: string }).id);

    // Buat resep fgB (10 pcs/batch: 200g flour + 100g butter)
    const recBRes = await apiJson("/api/recipes", {
      method: "POST",
      token: adminLogin.token,
      body: {
        productId: fgB.id,
        name: `Resep ${fgB.name}`,
        yieldQuantity: 10,
        items: [
          { ingredientId: rmFlour.id, quantity: 200, unit: "gram" },
          { ingredientId: rmButter.id, quantity: 100, unit: "gram" },
        ],
      },
    });
    assert.equal(recBRes.status, 201, recBRes.body.message);
    createdRecipeIds.push((recBRes.body.data as { id: string }).id);

    // Buat resep fgZeroCost dengan bahan baku tanpa harga (untuk uji incompleteRecipes)
    const recZeroRes = await apiJson("/api/recipes", {
      method: "POST",
      token: adminLogin.token,
      body: {
        productId: fgZeroCost.id,
        name: `Resep ${fgZeroCost.name}`,
        yieldQuantity: 5,
        items: [
          { ingredientId: rmFlour.id, quantity: 100, unit: "gram" },
          { ingredientId: rmNoCost.id, quantity: 10, unit: "ml" },
        ],
      },
    });
    assert.equal(recZeroRes.status, 201, recZeroRes.body.message);
    const recZeroId = (recZeroRes.body.data as { id: string }).id;
    createdRecipeIds.push(recZeroId);

    let batch1Id = "";
    let batch2Id = "";
    let sale1Id = "";
    let sale2Id = "";

    // 2. Produksi Batch 1 (Rp 6.000/pcs) & Penjualan #1 menggunakan HPP produksi Batch 1 tanpa mengubah Product.costPrice
    await recordAsync(
      "Produksi Batch 1 (HPP Rp 6.000/pcs) & POS Sale #1 menyalin HPP produksi terbaru ke SaleItem.costPriceSnapshot tanpa mengubah Product.costPrice",
      async () => {
        // Batch 1 fgA: 500*20 + 250*200 = 60.000 / 10 = 6.000/pcs
        const p1 = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: fgA.id,
            batchCount: 1,
            addToFinishedStock: true,
            idempotencyKey: `qa85-b1-${stamp}`,
          },
        });
        assert.equal(p1.status, 201, p1.body.message);
        const p1Data = p1.body.data as {
          id: string;
          totalIngredientCost: number;
          unitProductionCost: number;
        };
        batch1Id = p1Data.id;
        createdProductionIds.push(batch1Id);
        assert.equal(p1Data.totalIngredientCost, 60000);
        assert.equal(p1Data.unitProductionCost, 6000);

        // Product.costPrice tidak diubah otomatis (tetap 9000)
        const prodAfter = await prisma.product.findUniqueOrThrow({
          where: { id: fgA.id },
        });
        assert.equal(Number(prodAfter.costPrice), 9000);

        // Sale #1: jual 2 pcs fgA @ Rp 25.000 = Rp 50.000
        const s1 = await apiJson("/api/sales", {
          method: "POST",
          token: adminLogin.token,
          body: {
            idempotencyKey: `qa85-s1-${stamp}`,
            items: [{ productId: fgA.id, quantity: 2 }],
            paymentMethod: "CASH",
            paidAmount: 50000,
            paymentConfirmed: true,
          },
        });
        assert.equal(s1.status, 201, s1.body.message);
        sale1Id = (s1.body.data as { id: string }).id;
        createdSaleIds.push(sale1Id);

        const s1Item = await prisma.saleItem.findFirstOrThrow({
          where: { saleId: sale1Id, productId: fgA.id },
        });
        assert.equal(Number(s1Item.costPriceSnapshot), 6000);
        assert.notEqual(Number(s1Item.costPriceSnapshot), 25000); // bukan sellingPrice
      },
    );

    // 3. Kenaikan harga tepung (PO Rp 30/g) -> Batch 2 (Rp 6.500/pcs) -> Sale #2 -> Snapshot Batch 1 & Sale #1 tetap immutable!
    await recordAsync(
      "Kenaikan harga bahan (Rp 20 -> Rp 30/g) mengubah HPP Batch 2 (Rp 6.500) & Sale #2, sementara snapshot Batch 1 & Sale #1 tetap immutable",
      async () => {
        // Terima PO 500g tepung @ Rp 30/gram (+50%)
        const poRes = await apiJson("/api/purchases", {
          method: "POST",
          token: adminLogin.token,
          body: {
            supplierId: supplier.id,
            status: "ORDERED",
            items: [{ productId: rmFlour.id, orderedQuantity: 500, unitCost: 30 }],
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

        // Batch 2 fgA: 500*30 + 250*200 = 65.000 / 10 = 6.500/pcs
        const p2 = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: fgA.id,
            batchCount: 1,
            addToFinishedStock: true,
            idempotencyKey: `qa85-b2-${stamp}`,
          },
        });
        assert.equal(p2.status, 201, p2.body.message);
        const p2Data = p2.body.data as {
          id: string;
          totalIngredientCost: number;
          unitProductionCost: number;
        };
        batch2Id = p2Data.id;
        createdProductionIds.push(batch2Id);
        assert.equal(p2Data.totalIngredientCost, 65000);
        assert.equal(p2Data.unitProductionCost, 6500);

        // Batch fgB: 200*30 + 100*200 = 26.000 / 10 = 2.600/pcs
        const pB = await apiJson("/api/productions", {
          method: "POST",
          token: adminLogin.token,
          body: {
            productId: fgB.id,
            batchCount: 1,
            addToFinishedStock: true,
            idempotencyKey: `qa85-bB-${stamp}`,
          },
        });
        assert.equal(pB.status, 201, pB.body.message);
        createdProductionIds.push((pB.body.data as { id: string }).id);

        // Sale #2: jual 2 pcs fgA @ Rp 25.000 = Rp 50.000 -> harus pakai HPP Batch 2 (6.500)
        const s2 = await apiJson("/api/sales", {
          method: "POST",
          token: adminLogin.token,
          body: {
            idempotencyKey: `qa85-s2-${stamp}`,
            items: [{ productId: fgA.id, quantity: 2 }],
            paymentMethod: "CASH",
            paidAmount: 50000,
            paymentConfirmed: true,
          },
        });
        assert.equal(s2.status, 201, s2.body.message);
        sale2Id = (s2.body.data as { id: string }).id;
        createdSaleIds.push(sale2Id);

        // Verifikasi Sale #2 = 6500, Sale #1 tetap 6000 (immutable!), Batch 1 tetap 60000/20 (immutable!)
        const [s1Item, s2Item, b1Ing] = await Promise.all([
          prisma.saleItem.findFirstOrThrow({ where: { saleId: sale1Id } }),
          prisma.saleItem.findFirstOrThrow({ where: { saleId: sale2Id } }),
          prisma.productionIngredient.findFirstOrThrow({
            where: { productionId: batch1Id, ingredientId: rmFlour.id },
          }),
        ]);
        assert.equal(Number(s1Item.costPriceSnapshot), 6000);
        assert.equal(Number(s2Item.costPriceSnapshot), 6500);
        assert.equal(Number(b1Ing.unitCostSnapshot), 20);
      },
    );

    // 4. Produk tanpa modal & tanpa produksi (costPrice = 0) -> SaleItem.costPriceSnapshot = null (bukan sellingPrice!)
    await recordAsync(
      "Penjualan produk tanpa HPP valid menyimpan costPriceSnapshot=null (tidak mengarang HPP dari sellingPrice) & gross profit historis akurat",
      async () => {
        const sZero = await apiJson("/api/sales", {
          method: "POST",
          token: adminLogin.token,
          body: {
            idempotencyKey: `qa85-s0-${stamp}`,
            items: [{ productId: fgZeroCost.id, quantity: 1 }],
            paymentMethod: "CASH",
            paidAmount: 15000,
            paymentConfirmed: true,
          },
        });
        assert.equal(sZero.status, 201, sZero.body.message);
        const sZeroId = (sZero.body.data as { id: string }).id;
        createdSaleIds.push(sZeroId);

        const sZeroItem = await prisma.saleItem.findFirstOrThrow({
          where: { saleId: sZeroId },
        });
        assert.equal(sZeroItem.costPriceSnapshot, null);

        // Cek laporan penjualan hari ini: transaksi fgA harus menampilkan grossProfit akurat (Sale1: 38.000, Sale2: 37.000)
        // dan transaksi fgZeroCost ditandai hasCompleteCostSnapshot=false (grossProfit=null)
        const salesReport = await apiJson(
          "/api/bakery-reports/sales?preset=today",
          { token: adminLogin.token },
        );
        assert.equal(salesReport.status, 200);
        const reportData = salesReport.body.data as {
          grossProfit: { status: string; missingSnapshotItemsCount: number };
          transactions: Array<{
            id: string;
            totalCogs: number | null;
            grossProfit: number | null;
            hasCompleteCostSnapshot: boolean;
          }>;
        };

        const tx1 = reportData.transactions.find((t) => t.id === sale1Id);
        const tx2 = reportData.transactions.find((t) => t.id === sale2Id);
        const tx0 = reportData.transactions.find((t) => t.id === sZeroId);
        assert.ok(tx1 && tx2 && tx0);
        assert.equal(tx1.totalCogs, 12000);
        assert.equal(tx1.grossProfit, 38000);
        assert.equal(tx2.totalCogs, 13000);
        assert.equal(tx2.grossProfit, 37000);
        assert.equal(tx0.hasCompleteCostSnapshot, false);
        assert.equal(tx0.grossProfit, null);
        assert.ok(reportData.grossProfit.missingSnapshotItemsCount >= 1);
      },
    );

    // 5. Laporan Production Costing: perbandingan estimasi vs aktual, perubahan harga bahan, riwayat batch, biaya tertinggi, incompleteRecipes, & 0 mutasi stok
    await recordAsync(
      "GET /api/bakery-reports/production-costing menghitung perbandingan estimasi vs aktual, perubahan harga bahan (+50%), riwayat batch, biaya tertinggi, & incompleteRecipes tanpa mutasi stok",
      async () => {
        const movementsBefore = await prisma.stockMovement.count();

        const res = await apiJson(
          "/api/bakery-reports/production-costing?preset=today",
          { token: adminLogin.token },
        );
        assert.equal(res.status, 200, res.body.message);
        const data = res.body.data as CostingReportData;

        // Pastikan tidak ada mutasi stok satu pun saat membaca laporan HPP
        const movementsAfter = await prisma.stockMovement.count();
        assert.equal(movementsAfter, movementsBefore);

        // Total biaya produksi: fgA (60.000 + 65.000 = 125.000) + fgB (26.000) = 151.000
        assert.ok(data.summary.totalProductionCost >= 151000);
        assert.equal(data.summary.highestCostProduct?.productId, fgA.id);
        assert.equal(data.summary.highestCostProduct?.totalActualCost, 125000);

        // Perbandingan fgA: actualAvg = 6.250, latestActual = 6.500, estimasi resep terkini = 6.500 -> variance = -250
        const compA = data.productComparisons.find((c) => c.productId === fgA.id);
        assert.ok(compA);
        assert.equal(compA.totalActualCost, 125000);
        assert.equal(compA.actualAvgUnitHpp, 6250);
        assert.equal(compA.earliestActualUnitHpp, 6000);
        assert.equal(compA.latestActualUnitHpp, 6500);
        assert.equal(compA.unitHppTrendDelta, 500);
        assert.equal(compA.estimatedRecipeUnitHpp, 6500);
        assert.equal(compA.variancePerUnit, -250);

        // Perubahan harga bahan baku rmFlour: 20 -> 30 (+10 / +50%)
        const flourChange = data.ingredientPriceChanges.find(
          (i) => i.ingredientId === rmFlour.id,
        );
        assert.ok(flourChange);
        assert.equal(flourChange.firstUnitCost, 20);
        assert.equal(flourChange.latestUnitCost, 30);
        assert.equal(flourChange.deltaAmount, 10);
        assert.equal(flourChange.deltaPercent, 50);
        assert.equal(flourChange.hasPriceChanged, true);

        // Riwayat batch fgA: Batch 2 mencatat delta +500 dari Batch 1
        const b2Row = data.batchHistory.find((b) => b.productionId === batch2Id);
        const b1Row = data.batchHistory.find((b) => b.productionId === batch1Id);
        assert.ok(b2Row && b1Row);
        assert.equal(b2Row.actualUnitHpp, 6500);
        assert.equal(b2Row.previousBatchUnitHpp, 6000);
        assert.equal(b2Row.deltaFromPreviousBatch, 500);
        assert.equal(b1Row.actualUnitHpp, 6000);
        assert.equal(b1Row.previousBatchUnitHpp, null);

        // Incomplete recipe warning untuk fgZeroCost (rmNoCost tanpa harga)
        const inc = data.incompleteRecipes.find((r) => r.recipeId === recZeroId);
        assert.ok(inc);
        assert.equal(inc.costCoverage, "PARTIAL");
        assert.ok(inc.missingIngredients.includes(rmNoCost.name));
      },
    );
  } finally {
    if (createdSaleIds.length > 0) {
      await prisma.activityLog.deleteMany({
        where: { entity: "sale", entityId: { in: createdSaleIds } },
      });
      await prisma.stockMovement.deleteMany({
        where: { referenceType: "SALE", referenceId: { in: createdSaleIds } },
      });
      await prisma.sale.deleteMany({
        where: { id: { in: createdSaleIds } },
      });
    }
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
    `\nRingkasan Stage 8.5: ${passed} PASS, ${failed} FAIL (Total ${passed + failed})`,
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
