import { assertTestBackendReady } from "./_bakery-test-env.js";

import assert from "node:assert/strict";

import "../src/config/env.js";
import {
  disconnectBakeryPrisma,
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
} from "../src/lib/bakery-prisma.js";
import { AUTH_COOKIE_NAME } from "../src/modules/auth/auth.cookies.js";
import { updateStoreSettingSchema } from "../src/modules/store-settings/store-setting.schema.js";
import { calculateSalePpn } from "../src/utils/ppn.js";

/**
 * Integration & Unit Test Fitur PPN (Pajak) ON/OFF — GANZU BAKERY POS.
 *
 * Menguji seluruh skenario wajib pada BAKERY_TEST_DATABASE_URL:
 * 1. PPN OFF: transaksi tanpa pajak.
 * 2. PPN ON (11%): transaksi menghitung pajak dengan benar.
 * 3. Perubahan persentase PPN.
 * 4. Transaksi dengan diskon (Dasar = Subtotal - Diskon).
 * 5. Pembayaran tunai (CASH) dan non-tunai (TRANSFER / QRIS).
 * 6. Snapshot PPN untuk struk (GET /api/sales/:id).
 * 7. Transaksi lama tetap menggunakan snapshot PPN setelah setting diubah.
 * 8. RBAC: CASHIER tidak dapat mengubah pengaturan (403) & tidak menerima HPP/modal/laba kotor.
 * 9. Total frontend (calculateSalePpn) dan backend sama persis + anti-manipulasi pajak dari client.
 * 10. Pembulatan nominal pajak konsisten, Activity Logs mencatat perubahan PPN, serta Laporan & CSV menyertakan PPN.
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

async function apiRaw(endpoint: string, options: { token: string }) {
  const res = await fetch(`${baseUrl}${endpoint}`, {
    headers: { Cookie: `${AUTH_COOKIE_NAME}=${options.token}` },
  });
  const text = await res.text();
  return { status: res.status, text };
}

async function main() {
  await assertTestBackendReady(baseUrl);
  console.log("\n=== INTEGRATION TEST FITUR PPN (PAJAK) ON/OFF ===\n");

  // 1. Unit test formula & Zod validation
  recordSync(
    "Unit test validasi Zod store-settings & konsistensi pembulatan calculateSalePpn",
    () => {
      assert.equal(
        updateStoreSettingSchema.safeParse({ taxEnabled: true, taxRate: -1 })
          .success,
        false,
      );
      assert.equal(
        updateStoreSettingSchema.safeParse({ taxEnabled: true, taxRate: 101 })
          .success,
        false,
      );
      assert.equal(
        updateStoreSettingSchema.safeParse({ taxEnabled: true, taxRate: 11.5 })
          .success,
        true,
      );

      // PPN OFF
      const offRes = calculateSalePpn({
        subtotal: 50_000,
        discount: 5_000,
        taxEnabled: false,
        taxRate: 11,
      });
      assert.equal(offRes.taxableAmount, 45_000);
      assert.equal(offRes.taxAmount, 0);
      assert.equal(offRes.taxRate, 0);
      assert.equal(offRes.totalAmount, 45_000);

      // PPN ON 11% dengan diskon
      const onRes = calculateSalePpn({
        subtotal: 50_000,
        discount: 5_000,
        taxEnabled: true,
        taxRate: 11,
      });
      assert.equal(onRes.taxableAmount, 45_000);
      assert.equal(onRes.taxAmount, 4_950);
      assert.equal(onRes.totalAmount, 49_950);

      // Pembulatan ganjil/desimal: 15.555 - 1.234 = 14.321 -> 14.321 * 11% = 1.575,31 -> 1.575
      const oddDown = calculateSalePpn({
        subtotal: 15_555,
        discount: 1_234,
        taxEnabled: true,
        taxRate: 11,
      });
      assert.equal(oddDown.taxableAmount, 14_321);
      assert.equal(oddDown.taxAmount, 1_575);
      assert.equal(oddDown.totalAmount, 15_896);

      // Pembulatan .5 ke atas: 15.550 * 11% = 1.710,5 -> 1.711
      const oddHalf = calculateSalePpn({
        subtotal: 15_550,
        discount: 0,
        taxEnabled: true,
        taxRate: 11,
      });
      assert.equal(oddHalf.taxAmount, 1_711);
      assert.equal(oddHalf.totalAmount, 17_261);
    },
  );

  if (!bakeryReady || !adminPassword || !cashierPassword) {
    throw new Error(
      "BAKERY_TEST_DATABASE_URL atau password seed tidak ditemukan di environment.",
    );
  }

  const db = getBakeryPrisma();
  const stamp = Date.now().toString(36).toUpperCase();
  const testStartTime = new Date();
  const createdSaleIds: string[] = [];
  const createdProductIds: string[] = [];
  let originalSetting: {
    storeName: string;
    tagline: string | null;
    address: string | null;
    phone: string | null;
    receiptHeader: string | null;
    receiptFooter: string | null;
    taxEnabled: boolean;
    taxRate: number;
  } | null = null;

  let adminToken = "";
  let cashierToken = "";

  try {
    // 2. Login Admin & Kasir
    await recordAsync("Login Admin & Kasir berhasil", async () => {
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

    // Simpan pengaturan toko awal agar dipulihkan di finally
    const initialSettingRes = await apiJson("/api/store-settings", {
      token: adminToken,
    });
    assert.equal(initialSettingRes.status, 200);
    originalSetting = initialSettingRes.body.data as typeof originalSetting;
    assert.ok(originalSetting);

    // Siapkan produk uji (Rp 20.000 & Rp 15.555 untuk uji pembulatan)
    const catsRes = await apiJson("/api/categories?page=1&pageSize=10", {
      token: adminToken,
    });
    assert.equal(catsRes.status, 200);
    const firstCat = (catsRes.body.data as Array<{ id: string }>)[0];
    assert.ok(firstCat, "Minimal 1 kategori harus tersedia");

    const [prodMainRes, prodOddRes] = await Promise.all([
      apiJson("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          sku: `GB-PPN1-${stamp}`,
          name: `Croissant PPN Test ${stamp}`,
          categoryId: firstCat.id,
          unit: "pcs",
          costPrice: 8_000,
          sellingPrice: 20_000,
          stock: 100,
          minStock: 5,
          isActive: true,
        },
      }),
      apiJson("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          sku: `GB-PPN2-${stamp}`,
          name: `Pastry Odd PPN ${stamp}`,
          categoryId: firstCat.id,
          unit: "pcs",
          costPrice: 6_000,
          sellingPrice: 15_555,
          stock: 100,
          minStock: 5,
          isActive: true,
        },
      }),
    ]);
    assert.equal(prodMainRes.status, 201);
    assert.equal(prodOddRes.status, 201);
    const pMainId = (prodMainRes.body.data as { id: string }).id;
    const pOddId = (prodOddRes.body.data as { id: string }).id;
    createdProductIds.push(pMainId, pOddId);

    // 3. RBAC: CASHIER tidak dapat mengubah pengaturan PPN (403)
    await recordAsync(
      "RBAC: CASHIER hanya dapat membaca pengaturan PPN (GET 200) dan ditolak mengubah (PUT 403)",
      async () => {
        const [getCashier, putCashier] = await Promise.all([
          apiJson("/api/store-settings", { token: cashierToken }),
          apiJson("/api/store-settings", {
            method: "PUT",
            token: cashierToken,
            body: { taxEnabled: true, taxRate: 15 },
          }),
        ]);
        assert.equal(getCashier.status, 200);
        assert.equal(putCashier.status, 403);
      },
    );

    // 4. Skenario PPN OFF: transaksi tanpa pajak
    let saleOffId = "";
    await recordAsync(
      "Skenario PPN OFF: transaksi tunai tanpa pajak (taxEnabled=false, taxRate=0, tax=0)",
      async () => {
        const setOff = await apiJson("/api/store-settings", {
          method: "PUT",
          token: adminToken,
          body: {
            ...originalSetting,
            taxEnabled: false,
            taxRate: 11,
          },
        });
        assert.equal(setOff.status, 200);
        const setData = setOff.body.data as {
          taxEnabled: boolean;
          taxRate: number;
        };
        assert.equal(setData.taxEnabled, false);
        assert.equal(setData.taxRate, 11);

        // Client mencoba mengirim tax palsu -> backend wajib mengabaikan!
        const res = await apiJson("/api/sales", {
          method: "POST",
          token: cashierToken,
          body: {
            idempotencyKey: `ppn-off-${stamp}`,
            items: [{ productId: pMainId, quantity: 2 }], // 40.000
            paymentMethod: "CASH",
            paidAmount: 50_000,
            discount: 0,
            tax: 9999,
            taxEnabled: true,
            taxRate: 50,
            totalAmount: 1000,
          },
        });
        assert.equal(res.status, 201);
        const sale = res.body.data as {
          id: string;
          subtotal: number;
          discount: number;
          taxEnabled: boolean;
          taxRate: number;
          tax: number;
          totalAmount: number;
          changeAmount: number;
        };
        saleOffId = sale.id;
        createdSaleIds.push(sale.id);

        assert.equal(sale.subtotal, 40_000);
        assert.equal(sale.discount, 0);
        assert.equal(sale.taxEnabled, false);
        assert.equal(sale.taxRate, 0);
        assert.equal(sale.tax, 0);
        assert.equal(sale.totalAmount, 40_000);
        assert.equal(sale.changeAmount, 10_000);
      },
    );

    // 5. Skenario PPN ON 11% + Diskon + Tunai & Non-Tunai + Anti-Manipulasi Total
    let saleOn11CashId = "";
    let saleOn11TransferId = "";
    await recordAsync(
      "Skenario PPN ON 11%: transaksi diskon (CASH) & non-tunai (TRANSFER) cocok antara frontend dan backend, manipulasi total ditolak",
      async () => {
        const setOn = await apiJson("/api/store-settings", {
          method: "PUT",
          token: adminToken,
          body: {
            ...originalSetting,
            taxEnabled: true,
            taxRate: 11,
          },
        });
        assert.equal(setOn.status, 200);

        // A. CASH dengan diskon: 3 x 20.000 = 60.000, diskon 10.000 -> Dasar 50.000 -> PPN 11% = 5.500 -> Total 55.500
        const expectedCash = calculateSalePpn({
          subtotal: 60_000,
          discount: 10_000,
          taxEnabled: true,
          taxRate: 11,
        });
        assert.equal(expectedCash.taxAmount, 5_500);
        assert.equal(expectedCash.totalAmount, 55_500);

        // Manipulasi bayar hanya sebesar subtotal setelah diskon (50.000 < 55.500) wajib ditolak 400!
        const shortRes = await apiJson("/api/sales", {
          method: "POST",
          token: cashierToken,
          body: {
            idempotencyKey: `ppn-short-${stamp}`,
            items: [{ productId: pMainId, quantity: 3 }],
            paymentMethod: "CASH",
            paidAmount: 50_000,
            discount: 10_000,
          },
        });
        assert.equal(shortRes.status, 400);

        const cashRes = await apiJson("/api/sales", {
          method: "POST",
          token: cashierToken,
          body: {
            idempotencyKey: `ppn-on11-cash-${stamp}`,
            items: [{ productId: pMainId, quantity: 3 }],
            paymentMethod: "CASH",
            paidAmount: 60_000,
            discount: 10_000,
            customerName: "Pelanggan Tunai PPN",
          },
        });
        assert.equal(cashRes.status, 201);
        const cashSale = cashRes.body.data as {
          id: string;
          subtotal: number;
          discount: number;
          taxEnabled: boolean;
          taxRate: number;
          tax: number;
          totalAmount: number;
          changeAmount: number;
        };
        saleOn11CashId = cashSale.id;
        createdSaleIds.push(cashSale.id);

        assert.equal(cashSale.subtotal, 60_000);
        assert.equal(cashSale.discount, 10_000);
        assert.equal(cashSale.taxEnabled, true);
        assert.equal(cashSale.taxRate, 11);
        assert.equal(cashSale.tax, expectedCash.taxAmount);
        assert.equal(cashSale.totalAmount, expectedCash.totalAmount);
        assert.equal(cashSale.changeAmount, 4_500);

        // B. Non-Tunai (TRANSFER) dengan pembulatan ganjil: 15.555 - 1.234 = 14.321 -> PPN 1.575 -> Total 15.896
        const expectedTransfer = calculateSalePpn({
          subtotal: 15_555,
          discount: 1_234,
          taxEnabled: true,
          taxRate: 11,
        });
        assert.equal(expectedTransfer.taxAmount, 1_575);
        assert.equal(expectedTransfer.totalAmount, 15_896);

        const transferRes = await apiJson("/api/sales", {
          method: "POST",
          token: cashierToken,
          body: {
            idempotencyKey: `ppn-on11-trf-${stamp}`,
            items: [{ productId: pOddId, quantity: 1 }],
            paymentMethod: "TRANSFER",
            paidAmount: expectedTransfer.totalAmount,
            paymentConfirmed: true,
            referenceNumber: `TRF-PPN-${stamp}`,
            discount: 1_234,
          },
        });
        assert.equal(transferRes.status, 201);
        const trfSale = transferRes.body.data as {
          id: string;
          taxEnabled: boolean;
          taxRate: number;
          tax: number;
          totalAmount: number;
        };
        saleOn11TransferId = trfSale.id;
        createdSaleIds.push(trfSale.id);

        assert.equal(trfSale.taxEnabled, true);
        assert.equal(trfSale.taxRate, 11);
        assert.equal(trfSale.tax, expectedTransfer.taxAmount);
        assert.equal(trfSale.totalAmount, expectedTransfer.totalAmount);
      },
    );

    // 6. Perubahan Persentase PPN (11% -> 12%) + Snapshot Transaksi Lama Tidak Berubah!
    let saleOn12Id = "";
    await recordAsync(
      "Perubahan persentase PPN (11% -> 12%) berlaku untuk transaksi baru & TIDAK mengubah snapshot transaksi lama",
      async () => {
        const set12 = await apiJson("/api/store-settings", {
          method: "PUT",
          token: adminToken,
          body: {
            ...originalSetting,
            taxEnabled: true,
            taxRate: 12,
          },
        });
        assert.equal(set12.status, 200);

        // Buat transaksi QRIS baru dengan PPN 12%: 1 x 20.000 = 20.000 -> PPN 12% = 2.400 -> Total 22.400
        const qrisRes = await apiJson("/api/sales", {
          method: "POST",
          token: adminToken,
          body: {
            idempotencyKey: `ppn-on12-qris-${stamp}`,
            items: [{ productId: pMainId, quantity: 1 }],
            paymentMethod: "QRIS",
            paidAmount: 22_400,
            paymentConfirmed: true,
            referenceNumber: `QRIS-PPN-${stamp}`,
          },
        });
        assert.equal(qrisRes.status, 201);
        const qrisSale = qrisRes.body.data as {
          id: string;
          taxEnabled: boolean;
          taxRate: number;
          tax: number;
          totalAmount: number;
        };
        saleOn12Id = qrisSale.id;
        createdSaleIds.push(qrisSale.id);
        assert.equal(qrisSale.taxEnabled, true);
        assert.equal(qrisSale.taxRate, 12);
        assert.equal(qrisSale.tax, 2_400);
        assert.equal(qrisSale.totalAmount, 22_400);

        // Matikan kembali PPN ke OFF lalu cek snapshot transaksi lama!
        const turnOff = await apiJson("/api/store-settings", {
          method: "PUT",
          token: adminToken,
          body: {
            ...originalSetting,
            taxEnabled: false,
            taxRate: 11,
          },
        });
        assert.equal(turnOff.status, 200);

        const [oldOffDetail, old11Detail, old11TrfDetail, old12Detail] =
          await Promise.all([
            apiJson(`/api/sales/${saleOffId}`, { token: adminToken }),
            apiJson(`/api/sales/${saleOn11CashId}`, { token: adminToken }),
            apiJson(`/api/sales/${saleOn11TransferId}`, { token: adminToken }),
            apiJson(`/api/sales/${saleOn12Id}`, { token: adminToken }),
          ]);

        assert.equal(oldOffDetail.status, 200);
        assert.equal(old11Detail.status, 200);
        assert.equal(old11TrfDetail.status, 200);
        assert.equal(old12Detail.status, 200);

        const sOff = oldOffDetail.body.data as {
          taxEnabled: boolean;
          taxRate: number;
          tax: number;
          totalAmount: number;
        };
        const s11 = old11Detail.body.data as typeof sOff;
        const s11Trf = old11TrfDetail.body.data as typeof sOff;
        const s12 = old12Detail.body.data as typeof sOff;

        assert.equal(sOff.taxEnabled, false);
        assert.equal(sOff.taxRate, 0);
        assert.equal(sOff.tax, 0);
        assert.equal(sOff.totalAmount, 40_000);

        assert.equal(s11.taxEnabled, true);
        assert.equal(s11.taxRate, 11);
        assert.equal(s11.tax, 5_500);
        assert.equal(s11.totalAmount, 55_500);

        assert.equal(s11Trf.taxEnabled, true);
        assert.equal(s11Trf.taxRate, 11);
        assert.equal(s11Trf.tax, 1_575);
        assert.equal(s11Trf.totalAmount, 15_896);

        assert.equal(s12.taxEnabled, true);
        assert.equal(s12.taxRate, 12);
        assert.equal(s12.tax, 2_400);
        assert.equal(s12.totalAmount, 22_400);
      },
    );

    // 7. Laporan Penjualan, Ekspor CSV & Keamanan CASHIER + Activity Log PPN
    await recordAsync(
      "Laporan, Ekspor CSV menyertakan snapshot PPN, CASHIER tetap tidak menerima HPP/modal/laba kotor, & Activity Log mencatat perubahan PPN",
      async () => {
        const [adminRep, cashierRep, adminTxCsv, cashierTxCsv, logsRes] =
          await Promise.all([
            apiJson("/api/bakery-reports/sales?preset=today", {
              token: adminToken,
            }),
            apiJson("/api/bakery-reports/sales?preset=today", {
              token: cashierToken,
            }),
            apiRaw("/api/bakery-reports/export?preset=today&type=transactions", {
              token: adminToken,
            }),
            apiRaw("/api/bakery-reports/export?preset=today&type=transactions", {
              token: cashierToken,
            }),
            apiJson(
              "/api/bakery-activity-logs?action=UPDATE_STORE_SETTING&page=1&pageSize=10",
              { token: adminToken },
            ),
          ]);

        assert.equal(adminRep.status, 200);
        assert.equal(cashierRep.status, 200);
        assert.equal(adminTxCsv.status, 200);
        assert.equal(cashierTxCsv.status, 200);
        assert.equal(logsRes.status, 200);

        const aData = adminRep.body.data as {
          summary: { totalTax: number };
          transactions: Array<{
            id: string;
            taxEnabled: boolean;
            taxRate: number;
            tax: number;
          }>;
        };
        // Total PPN minimal = 0 + 5.500 + 1.575 + 2.400 = 9.475
        assert.ok(aData.summary.totalTax >= 9_475);
        const tx12 = aData.transactions.find((t) => t.id === saleOn12Id);
        assert.ok(tx12);
        assert.equal(tx12.taxEnabled, true);
        assert.equal(tx12.taxRate, 12);
        assert.equal(tx12.tax, 2_400);

        // Kasir laporan tidak boleh memuat grossProfit maupun HPP
        const cData = cashierRep.body.data as {
          summary: { totalTax: number };
          grossProfit: unknown;
          transactions: Array<{ totalCogs: unknown; grossProfit: unknown }>;
        };
        // Kasir hanya transaksi miliknya (5.500 + 1.575 = 7.075)
        assert.ok(cData.summary.totalTax >= 7_075);
        assert.equal(cData.grossProfit, null);
        for (const t of cData.transactions) {
          assert.equal(t.totalCogs, null);
          assert.equal(t.grossProfit, null);
        }

        // CSV menyertakan PPN untuk Admin & Kasir, tanpa HPP/Modal untuk Kasir
        const adminHeader = adminTxCsv.text.split("\r\n")[0] ?? "";
        const cashierHeader = cashierTxCsv.text.split("\r\n")[0] ?? "";
        assert.ok(adminHeader.includes("Status PPN"));
        assert.ok(adminHeader.includes("Tarif PPN (%)"));
        assert.ok(adminHeader.includes("Nominal PPN (Rp)"));
        assert.ok(cashierHeader.includes("Status PPN"));
        assert.ok(cashierHeader.includes("Tarif PPN (%)"));
        assert.ok(cashierHeader.includes("Nominal PPN (Rp)"));
        assert.equal(cashierHeader.includes("HPP"), false);
        assert.equal(cashierHeader.includes("Laba Kotor"), false);
        assert.equal(cashierHeader.includes("Modal"), false);

        // Activity Log mencatat perubahan pengaturan PPN
        const logs = logsRes.body.data as Array<{
          action: string;
          description: string | null;
        }>;
        assert.ok(
          logs.some(
            (l) =>
              l.action === "UPDATE_STORE_SETTING" &&
              (l.description ?? "").includes("PPN"),
          ),
          "Perubahan pengaturan PPN harus tercatat di activity_logs",
        );
      },
    );
  } finally {
    // Pulihkan StoreSetting ke keadaan awal dan hapus data uji sementara
    if (originalSetting) {
      await db.storeSetting.upsert({
        where: { id: "ganzu-bakery-main" },
        update: {
          storeName: originalSetting.storeName,
          tagline: originalSetting.tagline,
          address: originalSetting.address,
          phone: originalSetting.phone,
          receiptHeader: originalSetting.receiptHeader,
          receiptFooter: originalSetting.receiptFooter,
          taxEnabled: originalSetting.taxEnabled,
          taxRate: originalSetting.taxRate,
        },
        create: {
          id: "ganzu-bakery-main",
          storeName: originalSetting.storeName,
          tagline: originalSetting.tagline,
          address: originalSetting.address,
          phone: originalSetting.phone,
          receiptHeader: originalSetting.receiptHeader,
          receiptFooter: originalSetting.receiptFooter,
          taxEnabled: originalSetting.taxEnabled,
          taxRate: originalSetting.taxRate,
        },
      });
    }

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

      await tx.activityLog.deleteMany({
        where: {
          action: { in: ["LOGIN", "LOGOUT", "UPDATE_STORE_SETTING"] },
          createdAt: { gte: testStartTime },
        },
      });
    });

    await disconnectBakeryPrisma();
  }

  console.log("\n==============================================================");
  console.log(`Hasil Test Fitur PPN: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    console.error("\nDaftar kegagalan:");
    for (const item of failures) {
      console.error(` - ${item}`);
    }
    process.exit(1);
  }
}

main().catch(async (error) => {
  console.error("[bakery-ppn-test] Error fatal:", error);
  await disconnectBakeryPrisma();
  process.exit(1);
});
