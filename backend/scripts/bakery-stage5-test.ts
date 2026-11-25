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
  createSaleSchema,
  listSalesQuerySchema,
} from "../src/modules/sales/sale.schema.js";

/**
 * Integration Test Tahap 5 — POS Kasir, Keranjang Belanja, Transaksi Penjualan,
 * Pembayaran (Cash, Transfer, QRIS, Debit), Struk GANZU BAKERY, Riwayat Transaksi,
 * Dashboard Summary, Anti-Double Transaction, & RBAC Admin/Kasir.
 *
 * Menggunakan produk & transaksi uji sementara yang dibersihkan otomatis di akhir
 * sehingga tidak menyentuh data produksi/seed maupun database Hotel lama.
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
    "\n=== INTEGRATION TEST TAHAP 5: POS KASIR, PEMBAYARAN & STRUK GANZU BAKERY ===\n",
  );

  // 1. Unit Validasi Zod
  recordSync("Validasi Zod skema transaksi penjualan & query riwayat", () => {
    assert.equal(
      createSaleSchema.safeParse({
        idempotencyKey: "pos-unit-test-key-001",
        items: [{ productId: "p1", quantity: 2 }],
        paymentMethod: "CASH",
        paidAmount: 50000,
      }).success,
      true,
    );

    assert.equal(
      createSaleSchema.safeParse({
        items: [],
        paymentMethod: "CASH",
        paidAmount: 10000,
      }).success,
      false,
    );

    assert.equal(
      createSaleSchema.safeParse({
        items: [{ productId: "p1", quantity: 0 }],
        paymentMethod: "CRYPTO",
        paidAmount: -1,
      }).success,
      false,
    );

    assert.equal(
      listSalesQuerySchema.safeParse({
        paymentMethod: "QRIS",
        startDate: "2026-11-01",
        endDate: "2026-11-30",
      }).success,
      true,
    );
  });

  await recordAsync("GET / menampilkan endpoint sales (/api/sales)", async () => {
    const res = await apiRequest("/");
    assert.equal(res.status, 200);
    assert.equal((res.body.data as Record<string, unknown>).sales, "/api/sales");
  });

  await recordAsync("Endpoint POS & transaksi tanpa login ditolak (401)", async () => {
    const [listRes, summaryRes, postRes] = await Promise.all([
      apiRequest("/api/sales"),
      apiRequest("/api/sales/dashboard-summary"),
      apiRequest("/api/sales", {
        method: "POST",
        body: { items: [], paymentMethod: "CASH", paidAmount: 1000 },
      }),
    ]);
    assert.equal(listRes.status, 401);
    assert.equal(summaryRes.status, 401);
    assert.equal(postRes.status, 401);
  });

  if (!bakeryReady) {
    throw new Error(
      "BAKERY_DATABASE_URL belum dikonfigurasi; pengujian live Tahap 5 memerlukan database Bakery.",
    );
  }

  if (!adminPassword || !cashierPassword) {
    throw new Error("Password akun seed tidak ditemukan di environment.");
  }

  let adminToken: string | null = null;
  let cashierToken: string | null = null;

  await recordAsync("Login Admin & Kasir berhasil untuk pengujian POS Tahap 5", async () => {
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

  await recordAsync("Validasi Zod HTTP 422 untuk keranjang kosong & metode bayar tidak valid", async () => {
    const bad = await apiRequest("/api/sales", {
      method: "POST",
      token: cashierToken,
      body: {
        items: [],
        paymentMethod: "INVALID",
        paidAmount: 0,
      },
    });
    assert.equal(bad.status, 422);
  });

  const db = getBakeryPrisma();
  const stamp = Date.now();
  const createdProductIds: string[] = [];
  const createdSaleIds: string[] = [];

  try {
    const firstCat = await db.category.findFirst({
      where: { isActive: true },
      select: { id: true },
    });
    if (!firstCat) {
      throw new Error("Kategori aktif tidak ditemukan di DB Bakery.");
    }

    // Buat 3 produk uji sementara: A (20k, stok 10), B (15k, stok 5), C (10k, stok 0)
    const [pA, pB, pC] = await Promise.all([
      apiRequest("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: `POS Roti A ${stamp}`,
          sku: `GB-POSA-${stamp}`,
          categoryId: firstCat.id,
          unit: "pcs",
          costPrice: 10000,
          sellingPrice: 20000,
          stock: 10,
          minStock: 3,
          isActive: true,
        },
      }),
      apiRequest("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: `POS Cake B ${stamp}`,
          sku: `GB-POSB-${stamp}`,
          categoryId: firstCat.id,
          unit: "slice",
          costPrice: 8000,
          sellingPrice: 15000,
          stock: 5,
          minStock: 2,
          isActive: true,
        },
      }),
      apiRequest("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: `POS Habis C ${stamp}`,
          sku: `GB-POSC-${stamp}`,
          categoryId: firstCat.id,
          unit: "pcs",
          costPrice: 5000,
          sellingPrice: 10000,
          stock: 0,
          minStock: 2,
          isActive: true,
        },
      }),
    ]);

    assert.equal(pA.status, 201);
    assert.equal(pB.status, 201);
    assert.equal(pC.status, 201);

    const prodAId = (pA.body.data as { id: string }).id;
    const prodBId = (pB.body.data as { id: string }).id;
    const prodCId = (pC.body.data as { id: string }).id;
    createdProductIds.push(prodAId, prodBId, prodCId);

    // 2. Validasi Stok (habis & melebihi stok)
    await recordAsync("Validasi stok: produk stok habis (0) & kuantitas melebihi stok ditolak (400)", async () => {
      const [outOfStock, overStock] = await Promise.all([
        apiRequest("/api/sales", {
          method: "POST",
          token: cashierToken,
          body: {
            idempotencyKey: `pos-oos-${stamp}`,
            items: [{ productId: prodCId, quantity: 1 }],
            paymentMethod: "CASH",
            paidAmount: 20000,
          },
        }),
        apiRequest("/api/sales", {
          method: "POST",
          token: cashierToken,
          body: {
            idempotencyKey: `pos-over-${stamp}`,
            items: [{ productId: prodBId, quantity: 6 }],
            paymentMethod: "CASH",
            paidAmount: 100000,
          },
        }),
      ]);
      assert.equal(outOfStock.status, 400);
      assert.equal(overStock.status, 400);
    });

    // 3. Penolakan pembayaran Cash kurang
    await recordAsync("Pembayaran Cash kurang ditolak (400) dan stok tidak berubah", async () => {
      // Total seharusnya: 2*20.000 + 1*15.000 = 55.000
      const shortPay = await apiRequest("/api/sales", {
        method: "POST",
        token: cashierToken,
        body: {
          idempotencyKey: `pos-short-${stamp}`,
          items: [
            { productId: prodAId, quantity: 2 },
            { productId: prodBId, quantity: 1 },
          ],
          paymentMethod: "CASH",
          paidAmount: 50000,
        },
      });
      assert.equal(shortPay.status, 400);

      const dbProdA = await db.product.findUnique({
        where: { id: prodAId },
        select: { stock: true },
      });
      assert.equal(dbProdA?.stock, 10);
    });

    // 4. Pembayaran Cash sukses oleh Kasir + kembalian + kurangi stok + mutasi stok + struk
    const cashKey = `pos-cash-${stamp}`;
    let cashierSaleId = "";
    let cashierInvoice = "";

    await recordAsync("Pembayaran Cash sukses (kembalian otomatis, harga dihitung backend, kurangi stok & catat stock_movements)", async () => {
      const res = await apiRequest("/api/sales", {
        method: "POST",
        token: cashierToken,
        body: {
          idempotencyKey: cashKey,
          items: [
            // Sertakan field harga palsu untuk memastikan backend mengabaikan harga dari client
            { productId: prodAId, quantity: 2, unitPrice: 1 },
            { productId: prodBId, quantity: 1, unitPrice: 1 },
          ],
          paymentMethod: "CASH",
          paidAmount: 100000,
          customerName: "Ibu Sari",
        },
      });
      assert.equal(res.status, 201);

      const sale = res.body.data as {
        id: string;
        invoiceNumber: string;
        subtotal: number;
        totalAmount: number;
        paidAmount: number;
        changeAmount: number;
        paymentMethod: string;
        store?: { storeName: string };
        items: Array<{ costPrice: number | null; subtotal: number }>;
      };
      cashierSaleId = sale.id;
      cashierInvoice = sale.invoiceNumber;
      createdSaleIds.push(sale.id);

      assert.ok(sale.invoiceNumber.startsWith("GB-"));
      assert.equal(sale.subtotal, 55000);
      assert.equal(sale.totalAmount, 55000);
      assert.equal(sale.paidAmount, 100000);
      assert.equal(sale.changeAmount, 45000);
      assert.equal(sale.paymentMethod, "CASH");
      assert.equal(sale.store?.storeName, "GANZU BAKERY");
      for (const item of sale.items) {
        assert.equal(item.costPrice, null); // Privasi harga pokok bagi Kasir
      }

      // Cek pengurangan stok otomatis di DB: A (10->8), B (5->4)
      const [dbA, dbB, movements] = await Promise.all([
        db.product.findUnique({ where: { id: prodAId }, select: { stock: true } }),
        db.product.findUnique({ where: { id: prodBId }, select: { stock: true } }),
        db.stockMovement.findMany({
          where: { referenceType: "SALE", referenceId: sale.id },
        }),
      ]);
      assert.equal(dbA?.stock, 8);
      assert.equal(dbB?.stock, 4);
      assert.equal(movements.length, 2);
      assert.ok(movements.every((m) => m.type === "OUT"));
    });

    // 5. Pencegahan transaksi ganda (idempotency replay)
    await recordAsync("Pencegahan transaksi ganda (idempotencyKey sama mengembalikan 200 replay tanpa kurangi stok lagi)", async () => {
      const replay = await apiRequest("/api/sales", {
        method: "POST",
        token: cashierToken,
        body: {
          idempotencyKey: cashKey,
          items: [
            { productId: prodAId, quantity: 2 },
            { productId: prodBId, quantity: 1 },
          ],
          paymentMethod: "CASH",
          paidAmount: 100000,
        },
      });
      assert.equal(replay.status, 200);
      assert.equal(replay.body.meta?.idempotentReplay, true);
      assert.equal(
        (replay.body.data as { invoiceNumber: string }).invoiceNumber,
        cashierInvoice,
      );

      // Pastikan stok tetap 8 dan 4 (tidak berkurang dua kali!)
      const [dbA, dbB] = await Promise.all([
        db.product.findUnique({ where: { id: prodAId }, select: { stock: true } }),
        db.product.findUnique({ where: { id: prodBId }, select: { stock: true } }),
      ]);
      assert.equal(dbA?.stock, 8);
      assert.equal(dbB?.stock, 4);
    });

    // 6. Pembayaran Transfer Bank (validasi konfirmasi & nominal pas + sukses)
    await recordAsync("Pembayaran TRANSFER menolak tanpa konfirmasi / nominal salah (400), lalu sukses (201)", async () => {
      const unconfirmed = await apiRequest("/api/sales", {
        method: "POST",
        token: cashierToken,
        body: {
          idempotencyKey: `pos-trf-unconf-${stamp}`,
          items: [{ productId: prodAId, quantity: 1 }],
          paymentMethod: "TRANSFER",
          paidAmount: 20000,
          paymentConfirmed: false,
        },
      });
      assert.equal(unconfirmed.status, 400);

      const mismatch = await apiRequest("/api/sales", {
        method: "POST",
        token: cashierToken,
        body: {
          idempotencyKey: `pos-trf-mis-${stamp}`,
          items: [{ productId: prodAId, quantity: 1 }],
          paymentMethod: "TRANSFER",
          paidAmount: 25000,
          paymentConfirmed: true,
        },
      });
      assert.equal(mismatch.status, 400);

      const ok = await apiRequest("/api/sales", {
        method: "POST",
        token: cashierToken,
        body: {
          idempotencyKey: `pos-trf-ok-${stamp}`,
          items: [{ productId: prodAId, quantity: 1 }],
          paymentMethod: "TRANSFER",
          paidAmount: 20000,
          paymentConfirmed: true,
          referenceNumber: `TRF-${stamp}`,
        },
      });
      assert.equal(ok.status, 201);
      const sale = ok.body.data as {
        id: string;
        paymentMethod: string;
        changeAmount: number;
      };
      createdSaleIds.push(sale.id);
      assert.equal(sale.paymentMethod, "TRANSFER");
      assert.equal(sale.changeAmount, 0);
    });

    // 7. Pembayaran QRIS (oleh Admin)
    let adminQrisSaleId = "";
    await recordAsync("Pembayaran QRIS oleh Admin berhasil (201) dengan nominal pas & referensi", async () => {
      const ok = await apiRequest("/api/sales", {
        method: "POST",
        token: adminToken,
        body: {
          idempotencyKey: `pos-qris-${stamp}`,
          items: [{ productId: prodAId, quantity: 1 }],
          paymentMethod: "QRIS",
          paidAmount: 20000,
          paymentConfirmed: true,
          referenceNumber: `QRIS-${stamp}`,
        },
      });
      assert.equal(ok.status, 201);
      const sale = ok.body.data as {
        id: string;
        paymentMethod: string;
        changeAmount: number;
      };
      adminQrisSaleId = sale.id;
      createdSaleIds.push(sale.id);
      assert.equal(sale.paymentMethod, "QRIS");
      assert.equal(sale.changeAmount, 0);
    });

    // 8. Pembayaran Debit (oleh Admin) + uji double-click BERSAMAAN (concurrent) pada stok terakhir!
    await recordAsync("Pembayaran DEBIT & double-click bersamaan (Promise.all) pada stok terakhir tetap aman tanpa transaksi ganda", async () => {
      // Saat ini stok Prod B = 4. Kirim 2 request serentak membeli seluruh 4 unit terakhir dengan idempotencyKey sama!
      const concurrentKey = `pos-debit-concurrent-${stamp}`;
      const payload = {
        idempotencyKey: concurrentKey,
        items: [{ productId: prodBId, quantity: 4 }],
        paymentMethod: "DEBIT",
        paidAmount: 60000,
        paymentConfirmed: true,
        referenceNumber: `EDC-${stamp}`,
      };

      const [r1, r2] = await Promise.all([
        apiRequest("/api/sales", { method: "POST", token: adminToken, body: payload }),
        apiRequest("/api/sales", { method: "POST", token: adminToken, body: payload }),
      ]);

      const statuses = [r1.status, r2.status].sort((a, b) => a - b);
      assert.deepEqual(statuses, [200, 201]);

      const sale1 = r1.body.data as { id: string; invoiceNumber: string; paymentMethod: string; changeAmount: number };
      const sale2 = r2.body.data as { id: string; invoiceNumber: string };
      assert.equal(sale1.id, sale2.id);
      assert.equal(sale1.invoiceNumber, sale2.invoiceNumber);
      assert.equal(sale1.paymentMethod, "DEBIT");
      assert.equal(sale1.changeAmount, 0);
      createdSaleIds.push(sale1.id);

      const dbB = await db.product.findUnique({ where: { id: prodBId }, select: { stock: true } });
      assert.equal(dbB?.stock, 0);
    });

    // 9. Detail struk & RBAC Admin vs Kasir
    await recordAsync("Detail struk (GANZU BAKERY) & RBAC: Kasir lihat transaksi sendiri (200), ditolak lihat transaksi Admin (403)", async () => {
      const [ownReceipt, forbiddenReceipt, adminViewCashierSale, cashierList, adminList] =
        await Promise.all([
          apiRequest(`/api/sales/${cashierSaleId}`, { token: cashierToken }),
          apiRequest(`/api/sales/${adminQrisSaleId}`, { token: cashierToken }),
          apiRequest(`/api/sales/${cashierSaleId}`, { token: adminToken }),
          apiRequest(`/api/sales?q=${encodeURIComponent(cashierInvoice)}`, {
            token: cashierToken,
          }),
          apiRequest("/api/sales?pageSize=50", { token: adminToken }),
        ]);

      assert.equal(ownReceipt.status, 200);
      assert.equal(
        (ownReceipt.body.data as { store?: { storeName: string } }).store
          ?.storeName,
        "GANZU BAKERY",
      );
      assert.equal(forbiddenReceipt.status, 403);
      assert.equal(adminViewCashierSale.status, 200);

      const cashierRows = cashierList.body.data as Array<{ id: string }>;
      assert.equal(cashierRows.length, 1);
      assert.equal(cashierRows[0]?.id, cashierSaleId);

      const adminRows = adminList.body.data as Array<{ id: string }>;
      assert.ok(adminRows.some((r) => r.id === cashierSaleId));
      assert.ok(adminRows.some((r) => r.id === adminQrisSaleId));
    });

    // 10. Dashboard Summary GANZU BAKERY
    await recordAsync("Dashboard summary menampilkan penjualan hari ini, transaksi, produk terlaris, dan metode pembayaran", async () => {
      const res = await apiRequest("/api/sales/dashboard-summary?days=7", {
        token: adminToken,
      });
      assert.equal(res.status, 200);
      const data = res.body.data as {
        today: { salesTotal: number; transactionCount: number };
        overall: { totalRevenue: number; totalTransactions: number };
        paymentMethods: Array<{ method: string; count: number }>;
        topProducts: Array<{ productId: string; totalQuantity: number }>;
      };

      // 4 transaksi uji total: 55k + 20k + 20k + 60k = 155.000
      assert.ok(data.today.transactionCount >= 4);
      assert.ok(data.today.salesTotal >= 155000);
      assert.ok(data.overall.totalRevenue >= 155000);
      assert.equal(data.paymentMethods.length, 4);
      assert.ok(data.topProducts.length > 0);
    });

    // 11. Konfigurasi Identitas Toko & Struk (/api/store-settings)
    await recordAsync("Identitas toko (/api/store-settings): Kasir baca-saja (PUT -> 403), Admin dapat mengatur & memulihkan tanpa mengubah transaksi lama", async () => {
      const [getBefore, cashierPut] = await Promise.all([
        apiRequest("/api/store-settings", { token: cashierToken }),
        apiRequest("/api/store-settings", {
          method: "PUT",
          token: cashierToken,
          body: { storeName: "Illegal Edit" },
        }),
      ]);
      assert.equal(getBefore.status, 200);
      assert.equal(cashierPut.status, 403);

      const original = getBefore.body.data as {
        storeName: string;
        tagline: string | null;
        address: string | null;
        phone: string | null;
        receiptHeader: string | null;
        receiptFooter: string | null;
      };

      const adminPut = await apiRequest("/api/store-settings", {
        method: "PUT",
        token: adminToken,
        body: {
          storeName: "GANZU BAKERY",
          tagline: original.tagline,
          address: "Jl. Uji Konfigurasi Toko",
          phone: "081200001111",
          receiptHeader: original.receiptHeader,
          receiptFooter: original.receiptFooter,
        },
      });
      assert.equal(adminPut.status, 200);
      const updated = adminPut.body.data as { address: string | null; phone: string | null };
      assert.equal(updated.address, "Jl. Uji Konfigurasi Toko");
      assert.equal(updated.phone, "081200001111");

      // Kembalikan ke konfigurasi semula agar tidak meninggalkan data uji
      const restore = await apiRequest("/api/store-settings", {
        method: "PUT",
        token: adminToken,
        body: {
          storeName: original.storeName,
          tagline: original.tagline,
          address: original.address,
          phone: original.phone,
          receiptHeader: original.receiptHeader,
          receiptFooter: original.receiptFooter,
        },
      });
      assert.equal(restore.status, 200);
    });
  } finally {
    // Cleanup bersih seluruh data uji sementara agar DB Bakery tidak terkotori.
    if (createdSaleIds.length > 0 || createdProductIds.length > 0) {
      await db.$transaction(async (tx) => {
        if (createdSaleIds.length > 0) {
          await tx.activityLog.deleteMany({
            where: { entityId: { in: createdSaleIds } },
          });
          await tx.stockMovement.deleteMany({
            where: {
              referenceType: "SALE",
              referenceId: { in: createdSaleIds },
            },
          });
          await tx.sale.deleteMany({
            where: { id: { in: createdSaleIds } },
          });
        }

        if (createdProductIds.length > 0) {
          await tx.activityLog.deleteMany({
            where: { entityId: { in: createdProductIds } },
          });
          await tx.stockMovement.deleteMany({
            where: { productId: { in: createdProductIds } },
          });
          await tx.product.deleteMany({
            where: { id: { in: createdProductIds } },
          });
        }
      });
    }
    await disconnectBakeryPrisma();
  }

  console.log("\n==============================================================");
  console.log(`Hasil Integration Test Tahap 5: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    console.error("\nDaftar kegagalan:");
    for (const item of failures) {
      console.error(` - ${item}`);
    }
    process.exit(1);
  }
}

main().catch(async (error) => {
  console.error("[bakery-stage5-test] Error fatal:", error);
  await disconnectBakeryPrisma();
  process.exit(1);
});
