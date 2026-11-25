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
  listMovementsQuerySchema,
  stockAdjustmentSchema,
  stockInSchema,
  stockOutSchema,
  stockWasteSchema,
  updateMinStockSchema,
} from "../src/modules/inventory/inventory.schema.js";

/**
 * Integration Test Tahap 4 — Manajemen Stok & Riwayat Mutasi Stok GANZU BAKERY POS.
 *
 * Menguji:
 * - Validasi Zod (unit & live HTTP 422)
 * - RBAC ADMIN vs CASHIER (401/403 + privasi harga modal)
 * - Stok Masuk (IN), Stok Keluar (OUT + anti-negatif), Penyesuaian (ADJUSTMENT),
 *   Waste/Kedaluwarsa (WASTE + anti-negatif), Batas Minimum Stok, & Peringatan Stok Minimum
 * - Filter Riwayat Mutasi Stok (produk, jenis mutasi, pencarian, rentang tanggal)
 * - Menggunakan produk uji sementara yang dibersihkan otomatis di akhir pengujian
 *   sehingga tidak mengubah data seed maupun database Hotel lama.
 */

const baseUrl =
  process.env.BAKERY_TEST_BASE_URL ??
  process.env.AUTH_TEST_BASE_URL ??
  "http://localhost:4000";

const bakeryReady = isBakeryDatabaseConfigured();

const adminEmail = bakeryReady
  ? "admin@ganzubakery.local"
  : "admin@pohoninn.local";
const cashierEmail = bakeryReady
  ? "kasir@ganzubakery.local"
  : "resepsionis@pohoninn.local";
const adminPassword = bakeryReady
  ? (process.env.BAKERY_SEED_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD)
  : process.env.SEED_ADMIN_PASSWORD;
const cashierPassword = bakeryReady
  ? (process.env.BAKERY_SEED_CASHIER_PASSWORD ??
    process.env.SEED_RECEPTIONIST_PASSWORD)
  : process.env.SEED_RECEPTIONIST_PASSWORD;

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

  return {
    status: res.status,
    token: match?.[1] ?? null,
  };
}

async function apiRequest(
  endpoint: string,
  options: { method?: string; token?: string | null; body?: unknown } = {},
) {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options.token) {
    headers.Cookie = `${AUTH_COOKIE_NAME}=${options.token}`;
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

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

  return {
    status: res.status,
    body,
  };
}

async function main() {
  await assertTestBackendReady(baseUrl);
  console.log(
    "\n=== INTEGRATION TEST TAHAP 4: MANAJEMEN STOK & MUTASI GANZU BAKERY POS ===\n",
  );

  // 1. Unit validasi Zod
  recordSync("Validasi Zod stok masuk, keluar, penyesuaian, waste, dan minStock", () => {
    assert.equal(
      stockInSchema.safeParse({
        productId: "prod-1",
        quantity: 10,
        notes: "Batch pagi",
      }).success,
      true,
    );
    assert.equal(
      stockInSchema.safeParse({ productId: "prod-1", quantity: 0 }).success,
      false,
    );

    assert.equal(
      stockOutSchema.safeParse({
        productId: "prod-1",
        quantity: 3,
        notes: "Tester pameran",
      }).success,
      true,
    );
    assert.equal(
      stockOutSchema.safeParse({
        productId: "prod-1",
        quantity: 3,
        notes: "",
      }).success,
      false,
    );

    assert.equal(
      stockAdjustmentSchema.safeParse({
        productId: "prod-1",
        newStock: 0,
        notes: "Stock opname akhir hari",
      }).success,
      true,
    );
    assert.equal(
      stockAdjustmentSchema.safeParse({
        productId: "prod-1",
        newStock: -2,
        notes: "Negatif tidak boleh",
      }).success,
      false,
    );

    assert.equal(
      stockWasteSchema.safeParse({
        productId: "prod-1",
        quantity: 2,
        notes: "Lewat batas kesegaran harian",
      }).success,
      true,
    );
    assert.equal(
      stockWasteSchema.safeParse({
        productId: "prod-1",
        quantity: 2,
        notes: "ab",
      }).success,
      false,
    );

    assert.equal(updateMinStockSchema.safeParse({ minStock: 5 }).success, true);
    assert.equal(
      updateMinStockSchema.safeParse({ minStock: -1 }).success,
      false,
    );
    assert.equal(
      listMovementsQuerySchema.safeParse({
        type: "WASTE",
        startDate: "2026-11-01",
        endDate: "2026-11-30",
      }).success,
      true,
    );
  });

  // 2. Endpoint discovery & unauthenticated check
  await recordAsync("GET / menampilkan endpoint inventory (/api/inventory)", async () => {
    const res = await apiRequest("/");
    assert.equal(res.status, 200);
    const data = res.body.data as Record<string, unknown>;
    assert.equal(data.inventory, "/api/inventory");
  });

  await recordAsync("Endpoint inventaris tanpa autentikasi ditolak (401)", async () => {
    const [ov, mov, stockIn] = await Promise.all([
      apiRequest("/api/inventory/overview"),
      apiRequest("/api/inventory/movements"),
      apiRequest("/api/inventory/in", {
        method: "POST",
        body: { productId: "x", quantity: 1 },
      }),
    ]);
    assert.equal(ov.status, 401);
    assert.equal(mov.status, 401);
    assert.equal(stockIn.status, 401);
  });

  if (!adminPassword || !cashierPassword) {
    throw new Error("Password seed tidak tersedia di environment.");
  }

  let adminToken: string | null = null;
  let cashierToken: string | null = null;

  await recordAsync("Login Admin & Kasir berhasil untuk pengujian Tahap 4", async () => {
    const [a, c] = await Promise.all([
      loginCookie(adminEmail, adminPassword),
      loginCookie(cashierEmail, cashierPassword),
    ]);
    assert.equal(a.status, 200);
    assert.ok(a.token);
    assert.equal(c.status, 200);
    assert.ok(c.token);
    adminToken = a.token;
    cashierToken = c.token;
  });

  // 3. RBAC Kasir
  await recordAsync("Kasir diizinkan melihat overview stok & riwayat mutasi (tanpa harga modal/unitCost)", async () => {
    const [ov, mov] = await Promise.all([
      apiRequest("/api/inventory/overview", { token: cashierToken }),
      apiRequest("/api/inventory/movements", { token: cashierToken }),
    ]);
    assert.equal(ov.status, 200);
    assert.equal(mov.status, 200);

    const ovData = ov.body.data as {
      products: Array<{ costPrice: number | null }>;
    };
    for (const p of ovData.products) {
      assert.equal(p.costPrice, null);
    }

    const movRows = mov.body.data as Array<{ unitCost: number | null }>;
    for (const m of movRows) {
      assert.equal(m.unitCost, null);
    }
  });

  await recordAsync("Kasir ditolak melakukan stok masuk, keluar, penyesuaian, waste, dan ubah minStock (403)", async () => {
    const [rIn, rOut, rAdj, rWaste, rMin] = await Promise.all([
      apiRequest("/api/inventory/in", {
        method: "POST",
        token: cashierToken,
        body: { productId: "dummy", quantity: 5 },
      }),
      apiRequest("/api/inventory/out", {
        method: "POST",
        token: cashierToken,
        body: { productId: "dummy", quantity: 1, notes: "Alasan uji" },
      }),
      apiRequest("/api/inventory/adjustment", {
        method: "POST",
        token: cashierToken,
        body: { productId: "dummy", newStock: 5, notes: "Alasan uji" },
      }),
      apiRequest("/api/inventory/waste", {
        method: "POST",
        token: cashierToken,
        body: { productId: "dummy", quantity: 1, notes: "Alasan uji" },
      }),
      apiRequest("/api/inventory/products/dummy/min-stock", {
        method: "PATCH",
        token: cashierToken,
        body: { minStock: 10 },
      }),
    ]);

    assert.equal(rIn.status, 403);
    assert.equal(rOut.status, 403);
    assert.equal(rAdj.status, 403);
    assert.equal(rWaste.status, 403);
    assert.equal(rMin.status, 403);
  });

  // 4. Validasi HTTP 422
  await recordAsync("Admin menerima 422 saat input stok masuk/keluar/penyesuaian/waste tidak valid", async () => {
    const [badIn, badOut, badAdj, badWaste, badMin] = await Promise.all([
      apiRequest("/api/inventory/in", {
        method: "POST",
        token: adminToken,
        body: { productId: "dummy", quantity: -5 },
      }),
      apiRequest("/api/inventory/out", {
        method: "POST",
        token: adminToken,
        body: { productId: "dummy", quantity: 2, notes: "" },
      }),
      apiRequest("/api/inventory/adjustment", {
        method: "POST",
        token: adminToken,
        body: { productId: "dummy", newStock: -1, notes: "ok" },
      }),
      apiRequest("/api/inventory/waste", {
        method: "POST",
        token: adminToken,
        body: { productId: "dummy", quantity: 0, notes: "Basi" },
      }),
      apiRequest("/api/inventory/products/dummy/min-stock", {
        method: "PATCH",
        token: adminToken,
        body: { minStock: -3 },
      }),
    ]);

    assert.equal(badIn.status, 422);
    assert.equal(badOut.status, 422);
    assert.equal(badAdj.status, 422);
    assert.equal(badWaste.status, 422);
    assert.equal(badMin.status, 422);
  });

  if (!bakeryReady) {
    throw new Error(
      "BAKERY_DATABASE_URL belum aktif; uji live transaksi Tahap 4 membutuhkan database Bakery.",
    );
  }

  // 5. Pengujian Live Transaksional PostgreSQL Bakery menggunakan produk sementara
  const db = getBakeryPrisma();
  const stamp = Date.now();
  let testProductId = "";
  const createdMovementIds: string[] = [];

  try {
    const [firstCategory, firstSupplier] = await Promise.all([
      db.category.findFirst({ where: { isActive: true }, select: { id: true } }),
      db.supplier.findFirst({ where: { isActive: true }, select: { id: true } }),
    ]);

    if (!firstCategory || !firstSupplier) {
      throw new Error("Kategori atau supplier seed tidak ditemukan.");
    }
    const testCategoryId = firstCategory.id;
    const testSupplierId = firstSupplier.id;

    // Buat produk uji sementara melalui API
    const prodCreate = await apiRequest("/api/products", {
      method: "POST",
      token: adminToken,
      body: {
        name: `Croissant Stok Uji ${stamp}`,
        sku: `GB-INV-${stamp}`,
        categoryId: testCategoryId,
        supplierId: testSupplierId,
        unit: "pcs",
        costPrice: 10000,
        sellingPrice: 20000,
        stock: 10,
        minStock: 5,
        isActive: true,
      },
    });
    assert.equal(prodCreate.status, 201);
    testProductId = (prodCreate.body.data as { id: string }).id;

    // A. Stok Masuk (10 -> 25)
    await recordAsync("Stok Masuk (IN) dengan supplier menambah stok 10 -> 25 dan mencatat mutasi", async () => {
      const res = await apiRequest("/api/inventory/in", {
        method: "POST",
        token: adminToken,
        body: {
          productId: testProductId,
          supplierId: testSupplierId,
          quantity: 15,
          unitCost: 9500,
          notes: `Restok supplier uji ${stamp}`,
        },
      });
      assert.equal(res.status, 201);
      const data = res.body.data as {
        id: string;
        type: string;
        quantity: number;
        stockBefore: number;
        stockAfter: number;
        delta: number;
        supplier: { id: string } | null;
      };
      createdMovementIds.push(data.id);
      assert.equal(data.type, "IN");
      assert.equal(data.quantity, 15);
      assert.equal(data.stockBefore, 10);
      assert.equal(data.stockAfter, 25);
      assert.equal(data.delta, 15);
      assert.equal(data.supplier?.id, testSupplierId);

      const dbProd = await db.product.findUnique({
        where: { id: testProductId },
        select: { stock: true },
      });
      assert.equal(dbProd?.stock, 25);
    });

    // B. Stok Keluar (25 -> 20) + Cegah Negatif
    await recordAsync("Stok Keluar (OUT) mengurangi stok 25 -> 20 dan mencegah stok negatif (400)", async () => {
      const res = await apiRequest("/api/inventory/out", {
        method: "POST",
        token: adminToken,
        body: {
          productId: testProductId,
          quantity: 5,
          notes: `Sample display uji ${stamp}`,
        },
      });
      assert.equal(res.status, 201);
      const data = res.body.data as {
        id: string;
        type: string;
        stockBefore: number;
        stockAfter: number;
        delta: number;
      };
      createdMovementIds.push(data.id);
      assert.equal(data.type, "OUT");
      assert.equal(data.stockBefore, 25);
      assert.equal(data.stockAfter, 20);
      assert.equal(data.delta, -5);

      const overWithdraw = await apiRequest("/api/inventory/out", {
        method: "POST",
        token: adminToken,
        body: {
          productId: testProductId,
          quantity: 500,
          notes: "Coba keluar melebihi stok",
        },
      });
      assert.equal(overWithdraw.status, 400);

      const dbProd = await db.product.findUnique({
        where: { id: testProductId },
        select: { stock: true },
      });
      assert.equal(dbProd?.stock, 20);
    });

    // C. Penyesuaian Stok (20 -> 8) + tolak no-op
    await recordAsync("Penyesuaian Stok (ADJUSTMENT) menyimpan sebelum/sesudah (20 -> 8) dan menolak stok sama (400)", async () => {
      const res = await apiRequest("/api/inventory/adjustment", {
        method: "POST",
        token: adminToken,
        body: {
          productId: testProductId,
          newStock: 8,
          notes: `Opname fisik uji ${stamp}`,
        },
      });
      assert.equal(res.status, 201);
      const data = res.body.data as {
        id: string;
        type: string;
        quantity: number;
        stockBefore: number;
        stockAfter: number;
        delta: number;
      };
      createdMovementIds.push(data.id);
      assert.equal(data.type, "ADJUSTMENT");
      assert.equal(data.stockBefore, 20);
      assert.equal(data.stockAfter, 8);
      assert.equal(data.quantity, 12);
      assert.equal(data.delta, -12);

      const noOp = await apiRequest("/api/inventory/adjustment", {
        method: "POST",
        token: adminToken,
        body: {
          productId: testProductId,
          newStock: 8,
          notes: "Tidak ada perubahan stok",
        },
      });
      assert.equal(noOp.status, 400);
    });

    // D. Waste / Kedaluwarsa (8 -> 5) + anti negatif
    await recordAsync("Waste / Kedaluwarsa (WASTE) mengurangi stok 8 -> 5 dan mencegah stok negatif (400)", async () => {
      const res = await apiRequest("/api/inventory/waste", {
        method: "POST",
        token: adminToken,
        body: {
          productId: testProductId,
          quantity: 3,
          notes: `Kedaluwarsa harian uji ${stamp}`,
        },
      });
      assert.equal(res.status, 201);
      const data = res.body.data as {
        id: string;
        type: string;
        stockBefore: number;
        stockAfter: number;
        delta: number;
      };
      createdMovementIds.push(data.id);
      assert.equal(data.type, "WASTE");
      assert.equal(data.stockBefore, 8);
      assert.equal(data.stockAfter, 5);
      assert.equal(data.delta, -3);

      const overWaste = await apiRequest("/api/inventory/waste", {
        method: "POST",
        token: adminToken,
        body: {
          productId: testProductId,
          quantity: 99,
          notes: "Waste berlebih tidak boleh negatif",
        },
      });
      assert.equal(overWaste.status, 400);
    });

    // E. Batas Minimum Stok & Peringatan Stok Minimum
    await recordAsync("Update batas minimum stok (minStock=10) memicu peringatan stok menipis pada overview", async () => {
      const patchRes = await apiRequest(
        `/api/inventory/products/${testProductId}/min-stock`,
        {
          method: "PATCH",
          token: adminToken,
          body: { minStock: 10 },
        },
      );
      assert.equal(patchRes.status, 200);
      const updated = patchRes.body.data as {
        minStock: number;
        stock: number;
        stockState: string;
      };
      assert.equal(updated.minStock, 10);
      assert.equal(updated.stock, 5);
      assert.equal(updated.stockState, "LOW");

      const alertRes = await apiRequest(
        `/api/inventory/overview?alertOnly=true&q=${encodeURIComponent(`GB-INV-${stamp}`)}`,
        { token: adminToken },
      );
      assert.equal(alertRes.status, 200);
      const ov = alertRes.body.data as {
        products: Array<{ id: string; stockState: string }>;
        alerts: Array<{ id: string }>;
      };
      assert.ok(ov.products.some((p) => p.id === testProductId && p.stockState === "LOW"));
      assert.ok(ov.alerts.some((a) => a.id === testProductId));
    });

    // F. Filter Riwayat Mutasi Stok (produk, jenis, pencarian, tanggal)
    await recordAsync("Riwayat mutasi stok mendukung filter produk, jenis mutasi, pencarian, dan rentang tanggal", async () => {
      const todayIso = new Date().toISOString().slice(0, 10);

      const [byProd, byWaste, bySearch, badDates] = await Promise.all([
        apiRequest(`/api/inventory/movements?productId=${testProductId}`, {
          token: adminToken,
        }),
        apiRequest(
          `/api/inventory/movements?productId=${testProductId}&type=WASTE&startDate=${todayIso}&endDate=${todayIso}`,
          { token: adminToken },
        ),
        apiRequest(
          `/api/inventory/movements?q=${encodeURIComponent(`Opname fisik uji ${stamp}`)}`,
          { token: adminToken },
        ),
        apiRequest(
          `/api/inventory/movements?startDate=2026-12-31&endDate=2026-01-01`,
          { token: adminToken },
        ),
      ]);

      assert.equal(byProd.status, 200);
      const prodRows = byProd.body.data as Array<{ type: string }>;
      // 1 INITIAL_STOCK + 4 mutasi (IN, OUT, ADJUSTMENT, WASTE) = 5 mutasi
      assert.equal(prodRows.length, 5);

      assert.equal(byWaste.status, 200);
      const wasteRows = byWaste.body.data as Array<{ type: string }>;
      assert.equal(wasteRows.length, 1);
      assert.equal(wasteRows[0]?.type, "WASTE");

      assert.equal(bySearch.status, 200);
      const searchRows = bySearch.body.data as Array<{ type: string }>;
      assert.equal(searchRows.length, 1);
      assert.equal(searchRows[0]?.type, "ADJUSTMENT");

      assert.equal(badDates.status, 400);
    });
  } finally {
    // Cleanup bersih data uji sementara agar DB Bakery tetap rapi seperti semula.
    if (testProductId) {
      await db.$transaction(async (tx) => {
        await tx.activityLog.deleteMany({
          where: {
            OR: [
              { entityId: testProductId },
              ...(createdMovementIds.length > 0
                ? [{ entityId: { in: createdMovementIds } }]
                : []),
            ],
          },
        });
        await tx.stockMovement.deleteMany({
          where: { productId: testProductId },
        });
        await tx.product.deleteMany({
          where: { id: testProductId },
        });
      });
    }
    await disconnectBakeryPrisma();
  }

  console.log("\n==============================================================");
  console.log(`Hasil Integration Test Tahap 4: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    console.error("\nDaftar kegagalan:");
    for (const item of failures) {
      console.error(` - ${item}`);
    }
    process.exit(1);
  }
}

main().catch(async (error) => {
  console.error("[bakery-stage4-test] Error fatal:", error);
  await disconnectBakeryPrisma();
  process.exit(1);
});
