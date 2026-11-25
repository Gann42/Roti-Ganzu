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
  createPurchaseSchema,
  receivePurchaseSchema,
  recordPurchasePaymentSchema,
  updatePurchaseStatusSchema,
} from "../src/modules/purchases/purchase.schema.js";
import { formatJakartaDate } from "../src/utils/jakarta-time.js";

/**
 * Integration Test Tahap 7 — Pembelian Bahan Baku, Penerimaan Barang (Parsial & Penuh),
 * Anti Double-Receive, Pembayaran Pembelian, Penyempurnaan Supplier, Dashboard Summary,
 * RBAC (Admin vs Kasir), & Activity Log GANZU BAKERY POS.
 *
 * Menggunakan data uji sementara yang dibersihkan di blok finally sehingga tidak
 * mengubah transaksi produksi maupun database Hotel lama.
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

async function main() {
  await assertTestBackendReady(baseUrl);
  console.log(
    "\n=== INTEGRATION TEST TAHAP 7: PEMBELIAN, PENERIMAAN, PEMBAYARAN & SUPPLIER ===\n",
  );

  // 1. Unit Zod Validation
  recordSync(
    "Validasi Zod skema pembelian, penerimaan, status, & pembayaran (qty, harga, duplikat, alasan batal)",
    () => {
      assert.equal(
        createPurchaseSchema.safeParse({
          supplierId: "sup1",
          status: "DRAFT",
          items: [{ productId: "p1", orderedQuantity: 0, unitCost: 1000 }],
        }).success,
        false,
      );
      assert.equal(
        createPurchaseSchema.safeParse({
          supplierId: "sup1",
          status: "DRAFT",
          items: [{ productId: "p1", orderedQuantity: 5, unitCost: -100 }],
        }).success,
        false,
      );
      assert.equal(
        createPurchaseSchema.safeParse({
          supplierId: "sup1",
          status: "ORDERED",
          items: [
            { productId: "p1", orderedQuantity: 2, unitCost: 5000 },
            { productId: "p1", orderedQuantity: 3, unitCost: 5000 },
          ],
        }).success,
        false,
      );
      assert.equal(
        createPurchaseSchema.safeParse({
          supplierId: "sup1",
          status: "RECEIVED", // Tidak boleh langsung RECEIVED saat create
          items: [{ productId: "p1", orderedQuantity: 2, unitCost: 5000 }],
        }).success,
        false,
      );
      assert.equal(
        updatePurchaseStatusSchema.safeParse({ status: "CANCELLED" }).success,
        false,
      );
      assert.equal(
        receivePurchaseSchema.safeParse({
          items: [{ purchaseItemId: "pi1", quantityReceived: 0 }],
        }).success,
        false,
      );
      assert.equal(
        recordPurchasePaymentSchema.safeParse({
          amount: 0,
          method: "TRANSFER",
        }).success,
        false,
      );
      assert.equal(
        createPurchaseSchema.safeParse({
          supplierId: "sup1",
          status: "ORDERED",
          items: [
            { productId: "p1", orderedQuantity: 5, unitCost: 12000 },
            { productId: "p2", orderedQuantity: 10, unitCost: 8500 },
          ],
        }).success,
        true,
      );
    },
  );

  // 2. Endpoint root & proteksi tanpa login
  await recordAsync(
    "GET / menampilkan /api/purchases & endpoint tanpa login ditolak (401)",
    async () => {
      const [root, unauthList, unauthSummary] = await Promise.all([
        apiJson("/"),
        apiJson("/api/purchases"),
        apiJson("/api/purchases/summary"),
      ]);
      assert.equal(root.status, 200);
      assert.equal(
        (root.body.data as { purchases?: string }).purchases,
        "/api/purchases",
      );
      assert.equal(unauthList.status, 401);
      assert.equal(unauthSummary.status, 401);
    },
  );

  if (!bakeryReady || !adminPassword || !cashierPassword) {
    throw new Error(
      "BAKERY_DATABASE_URL atau password seed tidak ditemukan di environment.",
    );
  }

  const testStartedAt = new Date();
  const db = getBakeryPrisma();
  const stamp = Date.now().toString(36).toUpperCase();
  const createdPurchaseIds: string[] = [];
  const createdProductIds: string[] = [];
  const createdSupplierIds: string[] = [];

  try {
    // 3. Login Admin & Kasir
    let adminToken = "";
    let cashierToken = "";
    await recordAsync("Login Admin & Kasir berhasil untuk pengujian Tahap 7", async () => {
      const [a, c] = await Promise.all([
        loginCookie(adminEmail, adminPassword),
        loginCookie(cashierEmail, cashierPassword),
      ]);
      assert.equal(a.status, 200);
      assert.equal(c.status, 200);
      assert.ok(a.token && c.token);
      adminToken = a.token;
      cashierToken = c.token;
    });

    // Siapkan supplier uji (aktif & nonaktif) + 2 produk uji
    const catsRes = await apiJson("/api/categories?page=1&pageSize=10", {
      token: adminToken,
    });
    assert.equal(catsRes.status, 200);
    const firstCat = (catsRes.body.data as Array<{ id: string }>)[0];
    assert.ok(firstCat, "Minimal 1 kategori harus tersedia");

    const [supActiveRes, supInactiveRes] = await Promise.all([
      apiJson("/api/suppliers", {
        method: "POST",
        token: adminToken,
        body: {
          name: `Supplier Uji Stage7 ${stamp}`,
          contactPerson: "Budi Bahan",
          phone: "081234567890",
          email: `sup7_${stamp.toLowerCase()}@example.local`,
          address: "Jl. Tepung Terigu No. 7",
          notes: "Supplier uji otomatis Stage 7",
          isActive: true,
        },
      }),
      apiJson("/api/suppliers", {
        method: "POST",
        token: adminToken,
        body: {
          name: `Supplier Nonaktif Stage7 ${stamp}`,
          phone: "081200000000",
          isActive: false,
        },
      }),
    ]);
    assert.equal(supActiveRes.status, 201);
    assert.equal(supInactiveRes.status, 201);
    const activeSupplierId = (supActiveRes.body.data as { id: string }).id;
    const inactiveSupplierId = (supInactiveRes.body.data as { id: string }).id;
    createdSupplierIds.push(activeSupplierId, inactiveSupplierId);

    const [p1Res, p2Res] = await Promise.all([
      apiJson("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: `Tepung Uji S7 ${stamp}`,
          sku: `GB-PO1-${stamp}`,
          categoryId: firstCat.id,
          supplierId: activeSupplierId,
          unit: "kg",
          costPrice: 12000,
          sellingPrice: 18000,
          stock: 10,
          minStock: 5,
          isActive: true,
        },
      }),
      apiJson("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: `Mentega Uji S7 ${stamp}`,
          sku: `GB-PO2-${stamp}`,
          categoryId: firstCat.id,
          supplierId: activeSupplierId,
          unit: "pack",
          costPrice: 25000,
          sellingPrice: 35000,
          stock: 4,
          minStock: 3,
          isActive: true,
        },
      }),
    ]);
    assert.equal(p1Res.status, 201);
    assert.equal(p2Res.status, 201);
    const p1Id = (p1Res.body.data as { id: string }).id;
    const p2Id = (p2Res.body.data as { id: string }).id;
    createdProductIds.push(p1Id, p2Id);

    // 4. Buat pembelian DRAFT multi-produk + validasi backend + stok TIDAK bertambah
    let mainPurchaseId = "";
    let mainPurchaseNumber = "";
    let item1Id = "";
    let item2Id = "";

    await recordAsync(
      "Membuat pembelian DRAFT multi-produk, validasi kuantitas/harga/supplier nonaktif, & stok tidak bertambah",
      async () => {
        // Tolak input tidak valid (422) & supplier nonaktif (400)
        const [badQty, badSupplier] = await Promise.all([
          apiJson("/api/purchases", {
            method: "POST",
            token: adminToken,
            body: {
              supplierId: activeSupplierId,
              status: "DRAFT",
              items: [{ productId: p1Id, orderedQuantity: 0, unitCost: 10000 }],
            },
          }),
          apiJson("/api/purchases", {
            method: "POST",
            token: adminToken,
            body: {
              supplierId: inactiveSupplierId,
              status: "DRAFT",
              items: [{ productId: p1Id, orderedQuantity: 5, unitCost: 12000 }],
            },
          }),
        ]);
        assert.equal(badQty.status, 422);
        assert.equal(badSupplier.status, 400);

        // Buat pembelian DRAFT dengan 2 produk:
        // P1: 10 kg * Rp 12.000 = Rp 120.000
        // P2: 5 pack * Rp 25.000 = Rp 125.000
        // Total = Rp 245.000
        const res = await apiJson("/api/purchases", {
          method: "POST",
          token: adminToken,
          body: {
            idempotencyKey: `po-main-${stamp}`,
            supplierId: activeSupplierId,
            status: "DRAFT",
            notes: `Pembelian uji utama ${stamp}`,
            items: [
              { productId: p1Id, orderedQuantity: 10, unitCost: 12000 },
              { productId: p2Id, orderedQuantity: 5, unitCost: 25000 },
            ],
          },
        });
        assert.equal(res.status, 201);
        const po = res.body.data as {
          id: string;
          purchaseNumber: string;
          status: string;
          paymentStatus: string;
          subtotal: number;
          totalAmount: number;
          paidAmount: number;
          remainingAmount: number;
          items: Array<{ id: string; productId: string; subtotal: number }>;
        };
        mainPurchaseId = po.id;
        mainPurchaseNumber = po.purchaseNumber;
        createdPurchaseIds.push(mainPurchaseId);

        assert.ok(po.purchaseNumber.startsWith("PO-"));
        assert.equal(po.status, "DRAFT");
        assert.equal(po.paymentStatus, "UNPAID");
        assert.equal(po.subtotal, 245000);
        assert.equal(po.totalAmount, 245000);
        assert.equal(po.paidAmount, 0);
        assert.equal(po.remainingAmount, 245000);
        assert.equal(po.items.length, 2);

        item1Id = po.items.find((i) => i.productId === p1Id)!.id;
        item2Id = po.items.find((i) => i.productId === p2Id)!.id;

        // Penerimaan pada status DRAFT wajib ditolak (400)
        const receiveDraft = await apiJson(`/api/purchases/${mainPurchaseId}/receive`, {
          method: "POST",
          token: adminToken,
          body: {
            items: [{ purchaseItemId: item1Id, quantityReceived: 1 }],
          },
        });
        assert.equal(receiveDraft.status, 400);

        // Pastikan stok tetap 10 dan 4
        const [p1Db, p2Db] = await Promise.all([
          db.product.findUnique({ where: { id: p1Id }, select: { stock: true } }),
          db.product.findUnique({ where: { id: p2Id }, select: { stock: true } }),
        ]);
        assert.equal(p1Db?.stock, 10);
        assert.equal(p2Db?.stock, 4);
      },
    );

    // 5. Edit pembelian DRAFT & ubah status ke ORDERED -> stok tetap TIDAK bertambah
    await recordAsync(
      "Edit pembelian DRAFT & ubah status ke ORDERED tidak menambah stok",
      async () => {
        // Edit kuantitas P2 dari 5 -> 6 (Total baru: 120.000 + 150.000 = 270.000)
        const editRes = await apiJson(`/api/purchases/${mainPurchaseId}`, {
          method: "PUT",
          token: adminToken,
          body: {
            supplierId: activeSupplierId,
            notes: `Pembelian uji utama diedit ${stamp}`,
            items: [
              { productId: p1Id, orderedQuantity: 10, unitCost: 12000 },
              { productId: p2Id, orderedQuantity: 6, unitCost: 25000 },
            ],
          },
        });
        assert.equal(editRes.status, 200);
        const edited = editRes.body.data as {
          totalAmount: number;
          items: Array<{ id: string; productId: string }>;
        };
        assert.equal(edited.totalAmount, 270000);
        item1Id = edited.items.find((i) => i.productId === p1Id)!.id;
        item2Id = edited.items.find((i) => i.productId === p2Id)!.id;

        const orderRes = await apiJson(`/api/purchases/${mainPurchaseId}/status`, {
          method: "PATCH",
          token: adminToken,
          body: { status: "ORDERED" },
        });
        assert.equal(orderRes.status, 200);
        assert.equal((orderRes.body.data as { status: string }).status, "ORDERED");

        const [p1Db, p2Db] = await Promise.all([
          db.product.findUnique({ where: { id: p1Id }, select: { stock: true } }),
          db.product.findUnique({ where: { id: p2Id }, select: { stock: true } }),
        ]);
        assert.equal(p1Db?.stock, 10);
        assert.equal(p2Db?.stock, 4);
      },
    );

    // 6. Penerimaan PARSIAL + Anti Double-Click Paralel (Promise.all) + StockMovement
    let firstReceiptId = "";
    await recordAsync(
      "Penerimaan parsial menambah stok sesuai diterima, mencatat StockMovement, & mencegah double-receive paralel",
      async () => {
        // Tolak jika salah satu item melebihi pesanan & pastikan TIDAK ADA perubahan parsial (rollback penuh)
        const overReceive = await apiJson(`/api/purchases/${mainPurchaseId}/receive`, {
          method: "POST",
          token: adminToken,
          body: {
            items: [
              { purchaseItemId: item1Id, quantityReceived: 2 }, // valid
              { purchaseItemId: item2Id, quantityReceived: 99 }, // melebihi sisa -> gagal seluruh transaksi!
            ],
          },
        });
        assert.equal(overReceive.status, 400);

        // Buktikan rollback konsisten: stok P1 tetap 10, P2 tetap 4, 0 penerimaan tercatat!
        const [p1AfterFail, p2AfterFail, receiptsAfterFail] = await Promise.all([
          db.product.findUnique({ where: { id: p1Id }, select: { stock: true } }),
          db.product.findUnique({ where: { id: p2Id }, select: { stock: true } }),
          db.purchaseReceipt.count({ where: { purchaseId: mainPurchaseId } }),
        ]);
        assert.equal(p1AfterFail?.stock, 10);
        assert.equal(p2AfterFail?.stock, 4);
        assert.equal(receiptsAfterFail, 0);

        // Kirim 2 request penerimaan parsial PARALEL dengan idempotencyKey sama (simulasi double-click!)
        // Terima P1: 4 dari 10, P2: 2 dari 6
        const dupKey = `grn-partial-${stamp}`;
        const [r1, r2] = await Promise.all([
          apiJson(`/api/purchases/${mainPurchaseId}/receive`, {
            method: "POST",
            token: adminToken,
            body: {
              idempotencyKey: dupKey,
              notes: "Penerimaan batch 1 parsial",
              items: [
                { purchaseItemId: item1Id, quantityReceived: 4 },
                { purchaseItemId: item2Id, quantityReceived: 2 },
              ],
            },
          }),
          apiJson(`/api/purchases/${mainPurchaseId}/receive`, {
            method: "POST",
            token: adminToken,
            body: {
              idempotencyKey: dupKey,
              notes: "Penerimaan batch 1 parsial",
              items: [
                { purchaseItemId: item1Id, quantityReceived: 4 },
                { purchaseItemId: item2Id, quantityReceived: 2 },
              ],
            },
          }),
        ]);

        const statuses = [r1.status, r2.status].sort();
        assert.deepEqual(statuses, [200, 201]);

        const payload1 = r1.body.data as {
          purchase: { status: string; paymentStatus: string };
          receipt: { id: string; receiptNumber: string };
        };
        const payload2 = r2.body.data as {
          receipt: { id: string };
        };
        assert.equal(payload1.receipt.id, payload2.receipt.id);
        firstReceiptId = payload1.receipt.id;
        assert.equal(payload1.purchase.status, "PARTIALLY_RECEIVED");
        // Penerimaan barang TIDAK mengubah paymentStatus menjadi PAID!
        assert.equal(payload1.purchase.paymentStatus, "UNPAID");

        // Verifikasi stok HANYA bertambah 1x (P1: 10 -> 14, P2: 4 -> 6)
        const [p1Db, p2Db, movements] = await Promise.all([
          db.product.findUnique({ where: { id: p1Id }, select: { stock: true } }),
          db.product.findUnique({ where: { id: p2Id }, select: { stock: true } }),
          db.stockMovement.findMany({
            where: {
              referenceType: "PURCHASE_RECEIPT",
              referenceId: firstReceiptId,
            },
          }),
        ]);
        assert.equal(p1Db?.stock, 14);
        assert.equal(p2Db?.stock, 6);
        assert.equal(movements.length, 2);

        const m1 = movements.find((m) => m.productId === p1Id)!;
        const m2 = movements.find((m) => m.productId === p2Id)!;
        assert.equal(m1.type, "IN");
        assert.equal(m1.stockBefore, 10);
        assert.equal(m1.stockAfter, 14);
        assert.equal(m1.quantity, 4);
        assert.equal(m1.supplierId, activeSupplierId);
        assert.equal(m2.stockBefore, 4);
        assert.equal(m2.stockAfter, 6);
        assert.equal(m2.quantity, 2);
      },
    );

    // 7. Penerimaan sisa barang -> RECEIVED + tolak penerimaan ulang (409) + tolak batal (400)
    await recordAsync(
      "Penerimaan sisa menyelesaikan status RECEIVED, menolak diterima dua kali (409), & menolak pembatalan (400)",
      async () => {
        // Sisa P1: 6, Sisa P2: 4
        const res = await apiJson(`/api/purchases/${mainPurchaseId}/receive`, {
          method: "POST",
          token: adminToken,
          body: {
            idempotencyKey: `grn-final-${stamp}`,
            notes: "Pelunasan pengiriman batch 2",
            items: [
              { purchaseItemId: item1Id, quantityReceived: 6 },
              { purchaseItemId: item2Id, quantityReceived: 4 },
            ],
          },
        });
        assert.equal(res.status, 201);
        const data = res.body.data as {
          purchase: {
            status: string;
            paymentStatus: string;
            totalOrderedQuantity: number;
            totalReceivedQuantity: number;
            receipts: unknown[];
          };
        };
        assert.equal(data.purchase.status, "RECEIVED");
        assert.equal(data.purchase.paymentStatus, "UNPAID"); // Tetap UNPAID!
        assert.equal(data.purchase.totalReceivedQuantity, 16);
        assert.equal(data.purchase.totalOrderedQuantity, 16);
        assert.equal(data.purchase.receipts.length, 2);

        // Stok akhir: P1 = 14 + 6 = 20, P2 = 6 + 4 = 10
        const [p1Db, p2Db] = await Promise.all([
          db.product.findUnique({ where: { id: p1Id }, select: { stock: true } }),
          db.product.findUnique({ where: { id: p2Id }, select: { stock: true } }),
        ]);
        assert.equal(p1Db?.stock, 20);
        assert.equal(p2Db?.stock, 10);

        // Coba terima lagi pada status RECEIVED dengan key baru -> wajib ditolak 409!
        const receiveAgain = await apiJson(
          `/api/purchases/${mainPurchaseId}/receive`,
          {
            method: "POST",
            token: adminToken,
            body: {
              idempotencyKey: `grn-again-${stamp}`,
              items: [{ purchaseItemId: item1Id, quantityReceived: 1 }],
            },
          },
        );
        assert.equal(receiveAgain.status, 409);

        // Coba batalkan pembelian yang sudah RECEIVED -> wajib ditolak 400!
        const cancelReceived = await apiJson(
          `/api/purchases/${mainPurchaseId}/status`,
          {
            method: "PATCH",
            token: adminToken,
            body: { status: "CANCELLED", cancelReason: "Tidak valid" },
          },
        );
        assert.equal(cancelReceived.status, 400);
      },
    );

    // 8. Pembelian CANCELLED tidak menambah stok, ditolak diterima & dibayar
    await recordAsync(
      "Pembelian CANCELLED tidak menambah stok dan menolak penerimaan maupun pembayaran",
      async () => {
        const createCancelPo = await apiJson("/api/purchases", {
          method: "POST",
          token: adminToken,
          body: {
            supplierId: activeSupplierId,
            status: "ORDERED",
            items: [{ productId: p1Id, orderedQuantity: 5, unitCost: 12000 }],
          },
        });
        assert.equal(createCancelPo.status, 201);
        const cancelPo = createCancelPo.body.data as {
          id: string;
          items: Array<{ id: string }>;
        };
        createdPurchaseIds.push(cancelPo.id);

        const cancelRes = await apiJson(`/api/purchases/${cancelPo.id}/status`, {
          method: "PATCH",
          token: adminToken,
          body: {
            status: "CANCELLED",
            cancelReason: "Supplier kehabisan stok bahan baku",
          },
        });
        assert.equal(cancelRes.status, 200);
        assert.equal(
          (cancelRes.body.data as { status: string }).status,
          "CANCELLED",
        );

        const [tryReceive, tryPay, p1Db] = await Promise.all([
          apiJson(`/api/purchases/${cancelPo.id}/receive`, {
            method: "POST",
            token: adminToken,
            body: {
              items: [{ purchaseItemId: cancelPo.items[0]!.id, quantityReceived: 5 }],
            },
          }),
          apiJson(`/api/purchases/${cancelPo.id}/payments`, {
            method: "POST",
            token: adminToken,
            body: { amount: 10000, method: "CASH" },
          }),
          db.product.findUnique({ where: { id: p1Id }, select: { stock: true } }),
        ]);

        assert.equal(tryReceive.status, 400);
        assert.equal(tryPay.status, 400);
        assert.equal(p1Db?.stock, 20); // Stok tetap 20!
      },
    );

    // 9. Pembayaran Sebagian (PARTIALLY_PAID) & Lunas (PAID) + Tolak Lebih Bayar + Idempotency
    await recordAsync(
      "Pembayaran sebagian (PARTIALLY_PAID), pelunasan (PAID), tolak lebih bayar (400), & anti double-payment",
      async () => {
        // Total tagihan mainPurchaseId = Rp 270.000
        // 1) Tolak jika lebih bayar (Rp 300.000 > Rp 270.000)
        const overPay = await apiJson(
          `/api/purchases/${mainPurchaseId}/payments`,
          {
            method: "POST",
            token: adminToken,
            body: { amount: 300000, method: "TRANSFER" },
          },
        );
        assert.equal(overPay.status, 400);

        // 2) Bayar sebagian Rp 100.000 (DP) + uji idempotency replay
        const dpKey = `ppy-dp-${stamp}`;
        const [dp1, dp2] = await Promise.all([
          apiJson(`/api/purchases/${mainPurchaseId}/payments`, {
            method: "POST",
            token: adminToken,
            body: {
              idempotencyKey: dpKey,
              amount: 100000,
              method: "TRANSFER",
              referenceNumber: `TRF-DP-${stamp}`,
              notes: "Pembayaran DP termin 1",
            },
          }),
          apiJson(`/api/purchases/${mainPurchaseId}/payments`, {
            method: "POST",
            token: adminToken,
            body: {
              idempotencyKey: dpKey,
              amount: 100000,
              method: "TRANSFER",
              referenceNumber: `TRF-DP-${stamp}`,
              notes: "Pembayaran DP termin 1",
            },
          }),
        ]);
        assert.deepEqual([dp1.status, dp2.status].sort(), [200, 201]);

        const afterDp = (
          dp1.body.data as {
            purchase: {
              paymentStatus: string;
              paidAmount: number;
              remainingAmount: number;
            };
          }
        ).purchase;
        assert.equal(afterDp.paymentStatus, "PARTIALLY_PAID");
        assert.equal(afterDp.paidAmount, 100000);
        assert.equal(afterDp.remainingAmount, 170000);

        // 3) Pelunasan sisa Rp 170.000
        const fullPay = await apiJson(
          `/api/purchases/${mainPurchaseId}/payments`,
          {
            method: "POST",
            token: adminToken,
            body: {
              idempotencyKey: `ppy-full-${stamp}`,
              amount: 170000,
              method: "CASH",
              notes: "Pelunasan faktur",
            },
          },
        );
        assert.equal(fullPay.status, 201);
        const afterFull = (
          fullPay.body.data as {
            purchase: {
              paymentStatus: string;
              paidAmount: number;
              remainingAmount: number;
              payments: unknown[];
            };
          }
        ).purchase;
        assert.equal(afterFull.paymentStatus, "PAID");
        assert.equal(afterFull.paidAmount, 270000);
        assert.equal(afterFull.remainingAmount, 0);
        assert.equal(afterFull.payments.length, 2);

        // 4) Tolak pembayaran tambahan setelah LUNAS
        const payAfterPaid = await apiJson(
          `/api/purchases/${mainPurchaseId}/payments`,
          {
            method: "POST",
            token: adminToken,
            body: { amount: 1000, method: "CASH" },
          },
        );
        assert.equal(payAfterPaid.status, 400);
      },
    );

    // 10. Riwayat pembelian, detail, filter (q, supplier, status, paymentStatus, tanggal), pagination & proteksi hapus supplier
    await recordAsync(
      "Riwayat pembelian, filter lengkap, pagination, detail transaksi, & proteksi hapus supplier berelasi pembelian",
      async () => {
        const today = formatJakartaDate();
        const [listQ, listFilter, badDate, detailRes, supDeleteBlocked] =
          await Promise.all([
            apiJson(
              `/api/purchases?q=${encodeURIComponent(mainPurchaseNumber)}&page=1&pageSize=5`,
              { token: adminToken },
            ),
            apiJson(
              `/api/purchases?supplierId=${activeSupplierId}&status=RECEIVED&paymentStatus=PAID&startDate=${today}&endDate=${today}&page=1&pageSize=10`,
              { token: adminToken },
            ),
            apiJson(
              `/api/purchases?startDate=2026-12-31&endDate=2026-01-01`,
              { token: adminToken },
            ),
            apiJson(`/api/purchases/${mainPurchaseId}`, { token: adminToken }),
            apiJson(`/api/suppliers/${activeSupplierId}`, {
              method: "DELETE",
              token: adminToken,
            }),
          ]);

        assert.equal(listQ.status, 200);
        assert.equal(listFilter.status, 200);
        assert.equal(badDate.status, 400);
        assert.equal(detailRes.status, 200);
        assert.equal(supDeleteBlocked.status, 409);

        const qRows = listQ.body.data as Array<{ id: string }>;
        const filterRows = listFilter.body.data as Array<{ id: string }>;
        assert.ok(qRows.some((r) => r.id === mainPurchaseId));
        assert.ok(filterRows.some((r) => r.id === mainPurchaseId));
        assert.ok(listQ.body.meta?.totalPages);

        const detail = detailRes.body.data as {
          items: unknown[];
          receipts: unknown[];
          payments: unknown[];
          supplier: { name: string };
        };
        assert.equal(detail.items.length, 2);
        assert.equal(detail.receipts.length, 2);
        assert.equal(detail.payments.length, 2);
        assert.ok(detail.supplier.name.includes("Supplier Uji Stage7"));
      },
    );

    // 11. RBAC Admin vs Kasir (backend) + Dashboard Summary (terpisah dari omzet penjualan)
    await recordAsync(
      "RBAC Kasir ditolak (403) pada seluruh endpoint pembelian & dashboard summary terpisah dari omzet",
      async () => {
        const [
          cList,
          cSummary,
          cDetail,
          cCreate,
          cReceive,
          cPay,
          cDash,
          aDash,
          aSummary,
        ] = await Promise.all([
          apiJson("/api/purchases", { token: cashierToken }),
          apiJson("/api/purchases/summary", { token: cashierToken }),
          apiJson(`/api/purchases/${mainPurchaseId}`, { token: cashierToken }),
          apiJson("/api/purchases", {
            method: "POST",
            token: cashierToken,
            body: {},
          }),
          apiJson(`/api/purchases/${mainPurchaseId}/receive`, {
            method: "POST",
            token: cashierToken,
            body: {},
          }),
          apiJson(`/api/purchases/${mainPurchaseId}/payments`, {
            method: "POST",
            token: cashierToken,
            body: {},
          }),
          apiJson("/api/sales/dashboard-summary", { token: cashierToken }),
          apiJson("/api/sales/dashboard-summary", { token: adminToken }),
          apiJson("/api/purchases/summary", { token: adminToken }),
        ]);

        assert.equal(cList.status, 403);
        assert.equal(cSummary.status, 403);
        assert.equal(cDetail.status, 403);
        assert.equal(cCreate.status, 403);
        assert.equal(cReceive.status, 403);
        assert.equal(cPay.status, 403);
        assert.equal(cDash.status, 200);
        assert.equal(aDash.status, 200);
        assert.equal(aSummary.status, 200);

        // Kasir tidak boleh melihat purchaseSummary di dashboard
        assert.equal(
          (cDash.body.data as { purchaseSummary: unknown }).purchaseSummary,
          null,
        );
        // Admin melihat purchaseSummary terpisah dari overall.totalRevenue
        const adminDash = aDash.body.data as {
          overall: { totalRevenue: number };
          purchaseSummary: {
            monthlyTotalAmount: number;
            totalPurchaseCount: number;
            activeSupplierCount: number;
            recentPurchases: Array<{ id: string }>;
          };
        };
        assert.ok(adminDash.purchaseSummary !== null);
        assert.ok(adminDash.purchaseSummary.monthlyTotalAmount >= 270000);
        assert.ok(adminDash.purchaseSummary.totalPurchaseCount >= 1);
        assert.ok(adminDash.purchaseSummary.activeSupplierCount >= 1);
        assert.ok(
          adminDash.purchaseSummary.recentPurchases.some(
            (p) => p.id === mainPurchaseId,
          ),
        );
      },
    );

    // 12. Activity Log (seluruh aksi pembelian + update supplier tercatat & Kasir ditolak)
    await recordAsync(
      "Activity Log mencatat seluruh aktivitas pembelian & edit supplier, serta menolak Kasir (403)",
      async () => {
        const updateSup = await apiJson(`/api/suppliers/${activeSupplierId}`, {
          method: "PUT",
          token: adminToken,
          body: {
            name: `Supplier Uji Stage7 ${stamp}`,
            contactPerson: "Budi Bahan Updated",
            phone: "081234567890",
            notes: "Updated untuk uji log Stage 7",
          },
        });
        assert.equal(updateSup.status, 200);

        const logs = await db.activityLog.findMany({
          where: {
            createdAt: { gte: testStartedAt },
            entityId: { in: [...createdPurchaseIds, activeSupplierId] },
          },
          select: { action: true, description: true },
        });
        const actions = new Set(logs.map((l) => l.action));
        for (const expectedAction of [
          "CREATE_PURCHASE",
          "UPDATE_PURCHASE",
          "CANCEL_PURCHASE",
          "RECEIVE_PURCHASE",
          "RECORD_PURCHASE_PAYMENT",
          "UPDATE_SUPPLIER",
        ]) {
          assert.ok(
            actions.has(expectedAction),
            `Aksi log ${expectedAction} wajib tercatat`,
          );
        }

        // Pastikan Kasir ditolak filter log pembelian (403)
        const cashierPurchaseLog = await apiJson(
          "/api/bakery-activity-logs?action=CREATE_PURCHASE",
          { token: cashierToken },
        );
        assert.equal(cashierPurchaseLog.status, 403);

        // Pastikan tidak ada data sensitif (password/token/cookie/DB URL) bocor pada log & API pembelian
        const detailForLeakCheck = await apiJson(
          `/api/purchases/${mainPurchaseId}`,
          { token: adminToken },
        );
        const serialized =
          JSON.stringify(detailForLeakCheck.body) + JSON.stringify(logs);
        assert.equal(/password|ganzu_bakery_session|postgresql:\/\/|\$2[aby]\$/i.test(serialized), false);
      },
    );

    // 13. Penerimaan PENUH langsung dalam 1 transaksi (ORDERED -> RECEIVED)
    await recordAsync(
      "Penerimaan penuh sekaligus mengubah status ORDERED -> RECEIVED, menambah stok akurat, & status bayar tetap UNPAID",
      async () => {
        const poRes = await apiJson("/api/purchases", {
          method: "POST",
          token: adminToken,
          body: {
            supplierId: activeSupplierId,
            status: "ORDERED",
            notes: `PO penerimaan penuh ${stamp}`,
            items: [{ productId: p1Id, orderedQuantity: 5, unitCost: 12000 }],
          },
        });
        assert.equal(poRes.status, 201);
        const fullPo = poRes.body.data as {
          id: string;
          items: Array<{ id: string }>;
        };
        createdPurchaseIds.push(fullPo.id);

        const stockBefore =
          (await db.product.findUnique({ where: { id: p1Id }, select: { stock: true } }))?.stock ?? 0;

        const recv = await apiJson(`/api/purchases/${fullPo.id}/receive`, {
          method: "POST",
          token: adminToken,
          body: {
            idempotencyKey: `grn-full-oneshot-${stamp}`,
            notes: "Penerimaan penuh 100%",
            items: [{ purchaseItemId: fullPo.items[0]!.id, quantityReceived: 5 }],
          },
        });
        assert.equal(recv.status, 201);
        const recvData = recv.body.data as {
          purchase: { status: string; paymentStatus: string; totalReceivedQuantity: number };
          receipt: { id: string; items: Array<{ stockBefore: number; stockAfter: number }> };
        };
        assert.equal(recvData.purchase.status, "RECEIVED");
        assert.equal(recvData.purchase.paymentStatus, "UNPAID");
        assert.equal(recvData.purchase.totalReceivedQuantity, 5);
        assert.equal(recvData.receipt.items[0]!.stockBefore, stockBefore);
        assert.equal(recvData.receipt.items[0]!.stockAfter, stockBefore + 5);

        const stockAfter =
          (await db.product.findUnique({ where: { id: p1Id }, select: { stock: true } }))?.stock ?? 0;
        assert.equal(stockAfter, stockBefore + 5);
      },
    );
  } finally {
    // Bersihkan HANYA data uji sementara Stage 7 (tidak menyentuh data produksi / Hotel DB!)
    if (createdPurchaseIds.length > 0) {
      const receiptIds = (
        await db.purchaseReceipt.findMany({
          where: { purchaseId: { in: createdPurchaseIds } },
          select: { id: true },
        })
      ).map((r) => r.id);

      if (receiptIds.length > 0) {
        await db.stockMovement.deleteMany({
          where: {
            referenceType: "PURCHASE_RECEIPT",
            referenceId: { in: receiptIds },
          },
        });
        await db.purchaseReceiptItem.deleteMany({
          where: { receiptId: { in: receiptIds } },
        });
        await db.purchaseReceipt.deleteMany({
          where: { id: { in: receiptIds } },
        });
      }

      await db.purchasePayment.deleteMany({
        where: { purchaseId: { in: createdPurchaseIds } },
      });
      await db.purchaseItem.deleteMany({
        where: { purchaseId: { in: createdPurchaseIds } },
      });
      await db.purchase.deleteMany({
        where: { id: { in: createdPurchaseIds } },
      });
    }

    if (createdProductIds.length > 0) {
      await db.stockMovement.deleteMany({
        where: { productId: { in: createdProductIds } },
      });
      await db.product.deleteMany({
        where: { id: { in: createdProductIds } },
      });
    }

    if (createdSupplierIds.length > 0) {
      await db.supplier.deleteMany({
        where: { id: { in: createdSupplierIds } },
      });
    }

    const cleanupEntityIds = [
      ...createdPurchaseIds,
      ...createdProductIds,
      ...createdSupplierIds,
    ];
    if (cleanupEntityIds.length > 0) {
      await db.activityLog.deleteMany({
        where: { entityId: { in: cleanupEntityIds } },
      });
    }
    await db.activityLog.deleteMany({
      where: {
        createdAt: { gte: testStartedAt },
        action: { in: ["LOGIN", "LOGOUT"] },
      },
    });
  }

  console.log("\n==============================================================");
  console.log(
    `Hasil Integration Test Tahap 7: ${passed} lulus, ${failed} gagal.`,
  );
  if (failures.length > 0) {
    console.error("\nDaftar kegagalan:");
    for (const f of failures) console.error(` - ${f}`);
  }

  await disconnectBakeryPrisma();
  if (failed > 0) process.exit(1);
}

main().catch(async (error) => {
  console.error("Test Tahap 7 berhenti karena error:", error);
  await disconnectBakeryPrisma().catch(() => {});
  process.exit(1);
});
