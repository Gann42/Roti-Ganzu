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
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
} from "../src/modules/products/product.schema.js";

/**
 * Integration Test Tahap 8.2 — Raw Material (RAW_MATERIAL) & POS Protection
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

interface ProductData {
  id: string;
  sku: string;
  name: string;
  productType: "FINISHED_GOOD" | "RAW_MATERIAL";
  unit: string;
  costPrice: number | null;
  sellingPrice: number;
  stock: number;
  minStock: number;
  isActive: boolean;
}

async function main() {
  await assertTestBackendReady(baseUrl);
  console.log(
    "\n=== INTEGRATION TEST TAHAP 8.2: RAW MATERIAL & POS PROTECTION ===\n",
  );

  // 1. Unit test Zod productType & sellingPrice validation
  recordSync(
    "Zod product.schema memvalidasi productType, default FINISHED_GOOD, & aturan sellingPrice",
    () => {
      const dummyCat = "clx1234567890abcdef123456";

      // Omitted productType defaults to FINISHED_GOOD
      const defaultParsed = createProductSchema.parse({
        name: "Roti Default",
        sku: "TEST-DEF-001",
        categoryId: dummyCat,
        costPrice: 5000,
        sellingPrice: 12000,
        stock: 10,
        minStock: 2,
      });
      assert.equal(defaultParsed.productType, "FINISHED_GOOD");

      // FINISHED_GOOD rejects sellingPrice = 0
      const fgZero = createProductSchema.safeParse({
        name: "Roti Harga Nol",
        sku: "TEST-FG-000",
        productType: "FINISHED_GOOD",
        categoryId: dummyCat,
        costPrice: 5000,
        sellingPrice: 0,
        stock: 10,
        minStock: 2,
      });
      assert.equal(fgZero.success, false);

      // RAW_MATERIAL allows sellingPrice = 0
      const rmZero = createProductSchema.safeParse({
        name: "Tepung Protein Tinggi",
        sku: "TEST-RM-001",
        productType: "RAW_MATERIAL",
        categoryId: dummyCat,
        unit: "gram",
        costPrice: 18,
        sellingPrice: 0,
        stock: 5000,
        minStock: 1000,
      });
      assert.equal(rmZero.success, true);

      // RAW_MATERIAL rejects negative sellingPrice
      const rmNeg = updateProductSchema.safeParse({
        name: "Tepung Negatif",
        sku: "TEST-RM-NEG",
        productType: "RAW_MATERIAL",
        categoryId: dummyCat,
        costPrice: 18,
        sellingPrice: -100,
        stock: 100,
        minStock: 10,
      });
      assert.equal(rmNeg.success, false);

      // Invalid productType rejected
      const badType = createProductSchema.safeParse({
        name: "Tipe Tidak Valid",
        sku: "TEST-BAD-001",
        productType: "SEMI_FINISHED",
        categoryId: dummyCat,
        costPrice: 1000,
        sellingPrice: 2000,
        stock: 10,
        minStock: 2,
      });
      assert.equal(badType.success, false);

      // Query filter validates productType
      const qValid = listProductsQuerySchema.safeParse({
        productType: "RAW_MATERIAL",
      });
      assert.equal(qValid.success, true);

      const qInvalid = listProductsQuerySchema.safeParse({
        productType: "UNKNOWN",
      });
      assert.equal(qInvalid.success, false);
    },
  );

  if (!bakeryReady) {
    throw new Error("BAKERY_TEST_DATABASE_URL belum siap.");
  }

  if (!adminPassword || !cashierPassword) {
    throw new Error(
      "BAKERY_SEED_ADMIN_PASSWORD / BAKERY_SEED_CASHIER_PASSWORD belum terisi.",
    );
  }

  const adminLogin = await loginCookie(adminEmail, adminPassword);
  assert.equal(adminLogin.status, 200, "Admin login harus berhasil (200)");
  assert.ok(adminLogin.token, "Token cookie Admin wajib ada");

  const cashierLogin = await loginCookie(cashierEmail, cashierPassword);
  assert.equal(cashierLogin.status, 200, "Cashier login harus berhasil (200)");
  assert.ok(cashierLogin.token, "Token cookie Cashier wajib ada");

  const prisma = getBakeryPrisma();
  const stamp = Date.now().toString().slice(-6);
  const createdProductIds: string[] = [];

  try {
    const category = await prisma.category.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
    });
    assert.ok(category, "Minimal satu kategori aktif diperlukan untuk pengujian.");

    const existingFinished = await prisma.product.findFirst({
      where: { isActive: true, productType: "FINISHED_GOOD", stock: { gte: 2 } },
      orderBy: { createdAt: "asc" },
    });
    assert.ok(
      existingFinished,
      "Minimal satu produk jadi aktif dengan stok >= 2 diperlukan.",
    );

    let createdFg: ProductData | null = null;
    let createdRm: ProductData | null = null;
    let createdLegacyDefault: ProductData | null = null;

    // 2. Produk lama / payload tanpa productType tetap FINISHED_GOOD
    await recordAsync(
      "Produk lama / payload tanpa productType otomatis menggunakan FINISHED_GOOD",
      async () => {
        const listRes = await apiJson("/api/products?pageSize=100", {
          token: adminLogin.token,
        });
        assert.equal(listRes.status, 200);
        const existingItems = listRes.body.data as ProductData[];
        assert.ok(existingItems.length > 0);
        assert.ok(
          existingItems.every(
            (p) =>
              p.productType === "FINISHED_GOOD" ||
              p.productType === "RAW_MATERIAL",
          ),
        );

        const res = await apiJson("/api/products", {
          method: "POST",
          token: adminLogin.token,
          body: {
            name: `QA82 Legacy Default ${stamp}`,
            sku: `QA82-LEG-${stamp}`,
            categoryId: category.id,
            unit: "pcs",
            costPrice: 8000,
            sellingPrice: 18000,
            stock: 15,
            minStock: 3,
            isActive: true,
          },
        });
        assert.equal(res.status, 201, res.body.message);
        createdLegacyDefault = res.body.data as ProductData;
        createdProductIds.push(createdLegacyDefault.id);
        assert.equal(createdLegacyDefault.productType, "FINISHED_GOOD");
      },
    );

    // 3. Membuat produk FINISHED_GOOD eksplisit
    await recordAsync(
      "Admin dapat membuat produk FINISHED_GOOD (sellingPrice > 0) dan ditolak jika sellingPrice = 0",
      async () => {
        const invalidRes = await apiJson("/api/products", {
          method: "POST",
          token: adminLogin.token,
          body: {
            name: `QA82 FG Zero ${stamp}`,
            sku: `QA82-FGZ-${stamp}`,
            productType: "FINISHED_GOOD",
            categoryId: category.id,
            unit: "pcs",
            costPrice: 7000,
            sellingPrice: 0,
            stock: 10,
            minStock: 2,
          },
        });
        assert.equal(invalidRes.status, 422);

        const res = await apiJson("/api/products", {
          method: "POST",
          token: adminLogin.token,
          body: {
            name: `QA82 Brioche Jadi ${stamp}`,
            sku: `QA82-FG-${stamp}`,
            productType: "FINISHED_GOOD",
            categoryId: category.id,
            unit: "pcs",
            costPrice: 10000,
            sellingPrice: 24000,
            stock: 12,
            minStock: 3,
            isActive: true,
          },
        });
        assert.equal(res.status, 201, res.body.message);
        createdFg = res.body.data as ProductData;
        createdProductIds.push(createdFg.id);
        assert.equal(createdFg.productType, "FINISHED_GOOD");
        assert.equal(createdFg.sellingPrice, 24000);
      },
    );

    // 4. Membuat produk RAW_MATERIAL dengan sellingPrice = 0
    await recordAsync(
      "Admin dapat membuat bahan baku RAW_MATERIAL dengan sellingPrice = 0 dan satuan dasar",
      async () => {
        const res = await apiJson("/api/products", {
          method: "POST",
          token: adminLogin.token,
          body: {
            name: `QA82 Tepung Terigu ${stamp}`,
            sku: `QA82-RM-${stamp}`,
            productType: "RAW_MATERIAL",
            categoryId: category.id,
            unit: "gram",
            costPrice: 18,
            sellingPrice: 0,
            stock: 5000,
            minStock: 1000,
            isActive: true,
          },
        });
        assert.equal(res.status, 201, res.body.message);
        createdRm = res.body.data as ProductData;
        createdProductIds.push(createdRm.id);
        assert.equal(createdRm.productType, "RAW_MATERIAL");
        assert.equal(createdRm.sellingPrice, 0);
        assert.equal(createdRm.unit, "gram");
        assert.equal(createdRm.stock, 5000);
      },
    );

    // 5. Mengubah tipe produk (Edit productType)
    await recordAsync(
      "Admin dapat mengubah tipe produk RAW_MATERIAL <-> FINISHED_GOOD dengan validasi harga jual",
      async () => {
        assert.ok(createdRm);

        // Gagal ubah ke FINISHED_GOOD jika sellingPrice masih 0
        const badSwitch = await apiJson(`/api/products/${createdRm.id}`, {
          method: "PUT",
          token: adminLogin.token,
          body: {
            name: createdRm.name,
            sku: createdRm.sku,
            productType: "FINISHED_GOOD",
            categoryId: category.id,
            unit: "gram",
            costPrice: 18,
            sellingPrice: 0,
            stock: 5000,
            minStock: 1000,
            isActive: true,
          },
        });
        assert.equal(badSwitch.status, 422);

        // Berhasil ubah ke FINISHED_GOOD jika sellingPrice > 0
        const toFg = await apiJson(`/api/products/${createdRm.id}`, {
          method: "PUT",
          token: adminLogin.token,
          body: {
            name: createdRm.name,
            sku: createdRm.sku,
            productType: "FINISHED_GOOD",
            categoryId: category.id,
            unit: "gram",
            costPrice: 18,
            sellingPrice: 25000,
            stock: 5000,
            minStock: 1000,
            isActive: true,
          },
        });
        assert.equal(toFg.status, 200, toFg.body.message);
        assert.equal((toFg.body.data as ProductData).productType, "FINISHED_GOOD");

        // Berhasil ubah kembali ke RAW_MATERIAL dengan sellingPrice = 0
        const backToRm = await apiJson(`/api/products/${createdRm.id}`, {
          method: "PUT",
          token: adminLogin.token,
          body: {
            name: createdRm.name,
            sku: createdRm.sku,
            productType: "RAW_MATERIAL",
            categoryId: category.id,
            unit: "gram",
            costPrice: 18,
            sellingPrice: 0,
            stock: 5000,
            minStock: 1000,
            isActive: true,
          },
        });
        assert.equal(backToRm.status, 200, backToRm.body.message);
        createdRm = backToRm.body.data as ProductData;
        assert.equal(createdRm.productType, "RAW_MATERIAL");
        assert.equal(createdRm.sellingPrice, 0);
      },
    );

    // 6. Filter produk berdasarkan productType
    await recordAsync(
      "Filter GET /api/products?productType=RAW_MATERIAL & FINISHED_GOOD bekerja akurat",
      async () => {
        assert.ok(createdRm && createdFg);

        const rmList = await apiJson(
          "/api/products?productType=RAW_MATERIAL&pageSize=100",
          { token: adminLogin.token },
        );
        assert.equal(rmList.status, 200);
        const rmItems = rmList.body.data as ProductData[];
        assert.ok(rmItems.length >= 1);
        assert.ok(rmItems.every((p) => p.productType === "RAW_MATERIAL"));
        assert.ok(rmItems.some((p) => p.id === createdRm!.id));
        assert.ok(!rmItems.some((p) => p.id === createdFg!.id));

        const fgList = await apiJson(
          "/api/products?productType=FINISHED_GOOD&pageSize=100",
          { token: adminLogin.token },
        );
        assert.equal(fgList.status, 200);
        const fgItems = fgList.body.data as ProductData[];
        assert.ok(fgItems.every((p) => p.productType === "FINISHED_GOOD"));
        assert.ok(fgItems.some((p) => p.id === createdFg!.id));
        assert.ok(!fgItems.some((p) => p.id === createdRm!.id));

        const summary = fgList.body.meta?.summary as
          | { finishedGoodProducts?: number; rawMaterialProducts?: number }
          | undefined;
        assert.ok(summary);
        assert.ok((summary.finishedGoodProducts ?? 0) >= 1);
        assert.ok((summary.rawMaterialProducts ?? 0) >= 1);
      },
    );

    // 7. RAW_MATERIAL tidak muncul di POS Admin
    await recordAsync(
      "Query POS Admin (isActive=true&productType=FINISHED_GOOD) menyembunyikan RAW_MATERIAL",
      async () => {
        assert.ok(createdRm && createdFg);
        const posAdminRes = await apiJson(
          "/api/products?isActive=true&productType=FINISHED_GOOD&pageSize=100",
          { token: adminLogin.token },
        );
        assert.equal(posAdminRes.status, 200);
        const items = posAdminRes.body.data as ProductData[];
        assert.ok(items.every((p) => p.productType === "FINISHED_GOOD"));
        assert.ok(!items.some((p) => p.id === createdRm!.id));
        assert.ok(items.some((p) => p.id === createdFg!.id));
      },
    );

    // 8. RAW_MATERIAL tidak muncul di POS Kasir & RBAC Cashier ketat
    await recordAsync(
      "Cashier hanya melihat FINISHED_GOOD aktif dan tidak dapat melihat RAW_MATERIAL meski memaksa filter/detail",
      async () => {
        assert.ok(createdRm && createdFg);

        const cashierDefault = await apiJson("/api/products?pageSize=100", {
          token: cashierLogin.token,
        });
        assert.equal(cashierDefault.status, 200);
        const defaultItems = cashierDefault.body.data as ProductData[];
        assert.ok(defaultItems.every((p) => p.productType === "FINISHED_GOOD"));
        assert.ok(!defaultItems.some((p) => p.id === createdRm!.id));
        assert.ok(defaultItems.some((p) => p.id === createdFg!.id));

        // Mencoba memaksa query productType=RAW_MATERIAL sebagai Kasir -> tetap diblokir
        const cashierForceRm = await apiJson(
          "/api/products?productType=RAW_MATERIAL&pageSize=100",
          { token: cashierLogin.token },
        );
        assert.equal(cashierForceRm.status, 200);
        const forcedItems = cashierForceRm.body.data as ProductData[];
        assert.ok(forcedItems.every((p) => p.productType === "FINISHED_GOOD"));
        assert.ok(!forcedItems.some((p) => p.id === createdRm!.id));

        // Mencoba GET detail RAW_MATERIAL sebagai Kasir -> 404
        const cashierDetail = await apiJson(`/api/products/${createdRm.id}`, {
          token: cashierLogin.token,
        });
        assert.equal(cashierDetail.status, 404);
      },
    );

    // 9 & 10. Backend menolak transaksi penjualan RAW_MATERIAL (HTTP 400) & stok/transaksi tidak berubah
    await recordAsync(
      "Backend POST /api/sales menolak penjualan RAW_MATERIAL (single & mixed, Admin & Cashier) dengan HTTP 400",
      async () => {
        assert.ok(createdRm);

        const rmBefore = await prisma.product.findUniqueOrThrow({
          where: { id: createdRm.id },
        });
        const fgBefore = await prisma.product.findUniqueOrThrow({
          where: { id: existingFinished.id },
        });
        const salesCountBefore = await prisma.sale.count();
        const movementsCountBefore = await prisma.stockMovement.count();

        // 9a. Admin mencoba menjual RAW_MATERIAL tunggal
        const adminSingle = await apiJson("/api/sales", {
          method: "POST",
          token: adminLogin.token,
          body: {
            idempotencyKey: `qa82-admin-rm-${stamp}`,
            items: [{ productId: createdRm.id, quantity: 1 }],
            paymentMethod: "CASH",
            paidAmount: 10000,
            paymentConfirmed: true,
          },
        });
        assert.equal(adminSingle.status, 400, adminSingle.body.message);
        assert.match(adminSingle.body.message ?? "", /bahan baku/i);

        // 9b. Cashier mencoba menjual RAW_MATERIAL tunggal
        const cashierSingle = await apiJson("/api/sales", {
          method: "POST",
          token: cashierLogin.token,
          body: {
            idempotencyKey: `qa82-cashier-rm-${stamp}`,
            items: [{ productId: createdRm.id, quantity: 1 }],
            paymentMethod: "CASH",
            paidAmount: 10000,
            paymentConfirmed: true,
          },
        });
        assert.equal(cashierSingle.status, 400, cashierSingle.body.message);

        // 9c. Admin mencoba menjual keranjang campuran (FINISHED_GOOD + RAW_MATERIAL)
        const adminMixed = await apiJson("/api/sales", {
          method: "POST",
          token: adminLogin.token,
          body: {
            idempotencyKey: `qa82-admin-mixed-${stamp}`,
            items: [
              { productId: existingFinished.id, quantity: 1 },
              { productId: createdRm.id, quantity: 5 },
            ],
            paymentMethod: "CASH",
            paidAmount: Number(existingFinished.sellingPrice) + 10000,
            paymentConfirmed: true,
          },
        });
        assert.equal(adminMixed.status, 400, adminMixed.body.message);

        // 9d. Cashier mencoba menjual keranjang campuran (FINISHED_GOOD + RAW_MATERIAL)
        const cashierMixed = await apiJson("/api/sales", {
          method: "POST",
          token: cashierLogin.token,
          body: {
            idempotencyKey: `qa82-cashier-mixed-${stamp}`,
            items: [
              { productId: existingFinished.id, quantity: 1 },
              { productId: createdRm.id, quantity: 5 },
            ],
            paymentMethod: "CASH",
            paidAmount: Number(existingFinished.sellingPrice) + 10000,
            paymentConfirmed: true,
          },
        });
        assert.equal(cashierMixed.status, 400, cashierMixed.body.message);

        // 10. Verifikasi stok & jumlah transaksi/mutasi 100% tidak berubah
        const rmAfter = await prisma.product.findUniqueOrThrow({
          where: { id: createdRm.id },
        });
        const fgAfter = await prisma.product.findUniqueOrThrow({
          where: { id: existingFinished.id },
        });
        const salesCountAfter = await prisma.sale.count();
        const movementsCountAfter = await prisma.stockMovement.count();

        assert.equal(rmAfter.stock, rmBefore.stock, "Stok RAW_MATERIAL tidak boleh berubah");
        assert.equal(
          fgAfter.stock,
          fgBefore.stock,
          "Stok FINISHED_GOOD dalam keranjang ditolak tidak boleh berubah",
        );
        assert.equal(
          salesCountAfter,
          salesCountBefore,
          "Tidak boleh ada record Sale baru saat transaksi ditolak",
        );
        assert.equal(
          movementsCountAfter,
          movementsCountBefore,
          "Tidak boleh ada record StockMovement baru saat transaksi ditolak",
        );
      },
    );
  } finally {
    if (createdProductIds.length > 0) {
      await prisma.activityLog.deleteMany({
        where: {
          entity: "PRODUCT",
          entityId: { in: createdProductIds },
        },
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
    `\nRingkasan Stage 8.2: ${passed} PASS, ${failed} FAIL (Total ${passed + failed})`,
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
