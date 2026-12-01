import { assertTestBackendReady } from "./_bakery-test-env.js";

import assert from "node:assert/strict";

import "../src/config/env.js";
import {
  disconnectBakeryPrisma,
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
} from "../src/lib/bakery-prisma.js";
import { AUTH_COOKIE_NAME } from "../src/modules/auth/auth.cookies.js";
import { createMidtransSnapSchema } from "../src/modules/sales/sale.schema.js";
import {
  calculateOrderPricing,
  calculateProductUnitDiscount,
} from "../src/utils/pricing.js";

/**
 * Integration & Unit Test Fitur Diskon Per Produk (melalui Edit Produk) & Diskon Global — GANZU BAKERY POS.
 *
 * Menguji seluruh 12 skenario wajib + regresi pada BAKERY_TEST_DATABASE_URL:
 * 1. Produk tanpa diskon
 * 2. Diskon persentase pada produk (termasuk qty > 1)
 * 3. Diskon nominal pada produk
 * 4. Diskon ON dan OFF pada Edit Produk
 * 5. Edit nilai diskon & validasi (negatif, >100%, >harga normal, RAW_MATERIAL)
 * 6. Harga setelah diskon otomatis berubah di master produk & POS
 * 7. POS menggunakan harga diskon terbaru dari database
 * 8. Manipulasi harga / diskon dari frontend ditolak backend (400)
 * 9. Diskon produk + diskon global (% & Rp)
 * 10. PPN ON dan OFF
 * 11. Riwayat transaksi lama tidak berubah setelah diskon produk diedit/dinonaktifkan
 * 12. Hak akses ADMIN dan CASHIER (Edit Produk 403, batas global kasir 403), Activity Logs, Laporan, CSV, & Midtrans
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
  console.log(
    "\n=== INTEGRATION TEST FITUR DISKON PER PRODUK (EDIT PRODUK) & DISKON GLOBAL ===\n",
  );

  // 1. Unit test calculateProductUnitDiscount & urutan perhitungan order pricing + Midtrans schema
  recordSync(
    "Unit test perhitungan diskon per produk, urutan (produk -> global -> PPN), & schema Midtrans",
    () => {
      const unitPct = calculateProductUnitDiscount({
        sellingPrice: 15_000,
        discountEnabled: true,
        discountType: "PERCENTAGE",
        discountValue: 10,
      });
      assert.equal(unitPct.unitDiscountAmount, 1_500);
      assert.equal(unitPct.discountedPrice, 13_500);

      const unitOff = calculateProductUnitDiscount({
        sellingPrice: 15_000,
        discountEnabled: false,
        discountType: "PERCENTAGE",
        discountValue: 10,
      });
      assert.equal(unitOff.unitDiscountAmount, 0);
      assert.equal(unitOff.discountedPrice, 15_000);

      // Roti 15.000 x 2, diskon 10% -> potongan 3.000 -> net 27.000; global 10% -> 2.700 -> net 24.300 -> PPN 11% = 2.673 -> 26.973
      const order = calculateOrderPricing({
        items: [
          {
            unitPrice: 15_000,
            quantity: 2,
            discountType: "PERCENTAGE",
            discountValue: 10,
          },
        ],
        globalDiscountType: "PERCENTAGE",
        globalDiscountValue: 10,
        taxEnabled: true,
        taxRate: 11,
      });
      assert.equal(order.subtotal, 30_000);
      assert.equal(order.itemDiscountTotal, 3_000);
      assert.equal(order.subtotalAfterItemDiscount, 27_000);
      assert.equal(order.globalDiscountAmount, 2_700);
      assert.equal(order.totalDiscount, 5_700);
      assert.equal(order.taxableAmount, 24_300);
      assert.equal(order.taxAmount, 2_673);
      assert.equal(order.totalAmount, 26_973);

      assert.equal(
        createMidtransSnapSchema.safeParse({
          grossAmount: order.totalAmount,
          discount: order.totalDiscount,
          items: [{ id: "prod1", name: "Roti", price: 15_000, quantity: 2 }],
        }).success,
        true,
      );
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
    cashierMaxDiscountPercent: number;
    cashierMaxDiscountAmount: number;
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

    const initialRes = await apiJson("/api/store-settings", {
      token: adminToken,
    });
    assert.equal(initialRes.status, 200);
    originalSetting = initialRes.body.data as typeof originalSetting;
    assert.ok(originalSetting);

    // Pastikan PPN OFF dahulu & batas kasir 20% / Rp 50.000
    const initSet = await apiJson("/api/store-settings", {
      method: "PUT",
      token: adminToken,
      body: {
        ...originalSetting,
        taxEnabled: false,
        taxRate: 11,
        cashierMaxDiscountPercent: 20,
        cashierMaxDiscountAmount: 50_000,
      },
    });
    assert.equal(initSet.status, 200);

    const catsRes = await apiJson("/api/categories?page=1&pageSize=10", {
      token: adminToken,
    });
    assert.equal(catsRes.status, 200);
    const firstCat = (catsRes.body.data as Array<{ id: string }>)[0];
    assert.ok(firstCat);

    // Siapkan 3 produk uji: P1 (Rp 15.000, modal 6.000), P2 (Rp 50.000, modal 20.000), RAW (Rp 0)
    const [p1Res, p2Res, rawRes] = await Promise.all([
      apiJson("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          sku: `GB-PD1-${stamp}`,
          name: `Roti Cokelat Promo ${stamp}`,
          productType: "FINISHED_GOOD",
          categoryId: firstCat.id,
          unit: "pcs",
          costPrice: 6_000,
          sellingPrice: 15_000,
          stock: 100,
          minStock: 5,
          isActive: true,
        },
      }),
      apiJson("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          sku: `GB-PD2-${stamp}`,
          name: `Cake Spesial Promo ${stamp}`,
          productType: "FINISHED_GOOD",
          categoryId: firstCat.id,
          unit: "box",
          costPrice: 20_000,
          sellingPrice: 50_000,
          stock: 100,
          minStock: 5,
          isActive: true,
        },
      }),
      apiJson("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          sku: `GB-RM1-${stamp}`,
          name: `Tepung Uji ${stamp}`,
          productType: "RAW_MATERIAL",
          categoryId: firstCat.id,
          unit: "gram",
          costPrice: 20,
          sellingPrice: 0,
          stock: 1000,
          minStock: 100,
          isActive: true,
        },
      }),
    ]);
    assert.equal(p1Res.status, 201);
    assert.equal(p2Res.status, 201);
    assert.equal(rawRes.status, 201);
    const p1Id = (p1Res.body.data as { id: string }).id;
    const p2Id = (p2Res.body.data as { id: string }).id;
    const rawId = (rawRes.body.data as { id: string }).id;
    createdProductIds.push(p1Id, p2Id, rawId);

    const p1BasePayload = {
      sku: `GB-PD1-${stamp}`,
      name: `Roti Cokelat Promo ${stamp}`,
      productType: "FINISHED_GOOD",
      categoryId: firstCat.id,
      unit: "pcs",
      costPrice: 6_000,
      sellingPrice: 15_000,
      stock: 100,
      minStock: 5,
      isActive: true,
    };

    const p2BasePayload = {
      sku: `GB-PD2-${stamp}`,
      name: `Cake Spesial Promo ${stamp}`,
      productType: "FINISHED_GOOD",
      categoryId: firstCat.id,
      unit: "box",
      costPrice: 20_000,
      sellingPrice: 50_000,
      stock: 100,
      minStock: 5,
      isActive: true,
    };

    // 3. Produk tanpa diskon (CASH, PPN OFF) & RBAC CASHIER ditolak edit diskon produk
    let noDiscSaleId = "";
    await recordAsync(
      "Produk tanpa diskon menjual harga normal & CASHIER ditolak mengubah diskon via Edit Produk (403)",
      async () => {
        const cashierEditRes = await apiJson(`/api/products/${p1Id}`, {
          method: "PUT",
          token: cashierToken,
          body: {
            ...p1BasePayload,
            discountEnabled: true,
            discountType: "PERCENTAGE",
            discountValue: 10,
          },
        });
        assert.equal(cashierEditRes.status, 403);

        const saleRes = await apiJson("/api/sales", {
          method: "POST",
          token: cashierToken,
          body: {
            idempotencyKey: `pd-none-${stamp}`,
            items: [{ productId: p1Id, quantity: 2 }],
            paymentMethod: "CASH",
            paidAmount: 30_000,
          },
        });
        assert.equal(saleRes.status, 201);
        const s = saleRes.body.data as {
          id: string;
          subtotal: number;
          itemDiscountTotal: number;
          totalAmount: number;
        };
        noDiscSaleId = s.id;
        createdSaleIds.push(s.id);
        assert.equal(s.subtotal, 30_000);
        assert.equal(s.itemDiscountTotal, 0);
        assert.equal(s.totalAmount, 30_000);
      },
    );

    // 4. Validasi pengaturan diskon di master produk (negatif, >100%, >harga normal, RAW_MATERIAL)
    await recordAsync(
      "Validasi Edit Produk: tolak diskon negatif, >100%, >harga normal, dan RAW_MATERIAL (422)",
      async () => {
        const [negRes, overPctRes, overFixedRes, rawDiscRes] = await Promise.all([
          apiJson(`/api/products/${p1Id}`, {
            method: "PUT",
            token: adminToken,
            body: {
              ...p1BasePayload,
              discountEnabled: true,
              discountType: "PERCENTAGE",
              discountValue: -5,
            },
          }),
          apiJson(`/api/products/${p1Id}`, {
            method: "PUT",
            token: adminToken,
            body: {
              ...p1BasePayload,
              discountEnabled: true,
              discountType: "PERCENTAGE",
              discountValue: 110,
            },
          }),
          apiJson(`/api/products/${p1Id}`, {
            method: "PUT",
            token: adminToken,
            body: {
              ...p1BasePayload,
              discountEnabled: true,
              discountType: "FIXED",
              discountValue: 20_000,
            },
          }),
          apiJson(`/api/products/${rawId}`, {
            method: "PUT",
            token: adminToken,
            body: {
              sku: `GB-RM1-${stamp}`,
              name: `Tepung Uji ${stamp}`,
              productType: "RAW_MATERIAL",
              categoryId: firstCat.id,
              unit: "gram",
              costPrice: 20,
              sellingPrice: 0,
              discountEnabled: true,
              discountType: "PERCENTAGE",
              discountValue: 10,
              stock: 1000,
              minStock: 100,
              isActive: true,
            },
          }),
        ]);
        assert.equal(negRes.status, 422);
        assert.equal(overPctRes.status, 422);
        assert.equal(overFixedRes.status, 422);
        assert.equal(rawDiscRes.status, 422);
      },
    );

    // 5. Diskon persentase (10% pada P1 Rp 15.000 -> Rp 13.500) & nominal (Rp 5.000 pada P2 Rp 50.000 -> Rp 45.000) via Edit Produk + POS otomatis
    let pctSaleId = "";
    await recordAsync(
      "Edit Produk aktifkan diskon persentase (10%) & nominal (Rp 5.000) lalu POS otomatis pakai harga diskon",
      async () => {
        const [u1, u2] = await Promise.all([
          apiJson(`/api/products/${p1Id}`, {
            method: "PUT",
            token: adminToken,
            body: {
              ...p1BasePayload,
              discountEnabled: true,
              discountType: "PERCENTAGE",
              discountValue: 10,
            },
          }),
          apiJson(`/api/products/${p2Id}`, {
            method: "PUT",
            token: adminToken,
            body: {
              ...p2BasePayload,
              discountEnabled: true,
              discountType: "FIXED",
              discountValue: 5_000,
            },
          }),
        ]);
        assert.equal(u1.status, 200);
        assert.equal(u2.status, 200);
        const d1 = u1.body.data as {
          discountEnabled: boolean;
          discountAmount: number;
          discountedPrice: number;
        };
        const d2 = u2.body.data as typeof d1;
        assert.equal(d1.discountEnabled, true);
        assert.equal(d1.discountAmount, 1_500);
        assert.equal(d1.discountedPrice, 13_500);
        assert.equal(d2.discountEnabled, true);
        assert.equal(d2.discountAmount, 5_000);
        assert.equal(d2.discountedPrice, 45_000);

        // Cashier query produk juga melihat diskon aktif & harga setelah diskon
        const cashierProd = await apiJson(`/api/products/${p1Id}`, {
          token: cashierToken,
        });
        assert.equal(cashierProd.status, 200);
        assert.equal(
          (cashierProd.body.data as { discountedPrice: number }).discountedPrice,
          13_500,
        );

        // POS Sale dengan P1 x 2 (otomatis 13.500 x 2 = 27.000) & P2 x 1 (otomatis 45.000) -> 72.000 (QRIS)
        const saleRes = await apiJson("/api/sales", {
          method: "POST",
          token: cashierToken,
          body: {
            idempotencyKey: `pd-auto-${stamp}`,
            items: [
              { productId: p1Id, quantity: 2 },
              { productId: p2Id, quantity: 1 },
            ],
            paymentMethod: "QRIS",
            paidAmount: 72_000,
            paymentConfirmed: true,
            referenceNumber: `QRIS-PD-${stamp}`,
          },
        });
        assert.equal(saleRes.status, 201);
        const s = saleRes.body.data as {
          id: string;
          subtotal: number;
          itemDiscountTotal: number;
          totalAmount: number;
          items: Array<{
            unitPrice: number;
            discountType: string;
            discountValue: number;
            discount: number;
            netSubtotal: number;
          }>;
        };
        pctSaleId = s.id;
        createdSaleIds.push(s.id);
        assert.equal(s.subtotal, 80_000); // (15.000*2) + 50.000
        assert.equal(s.itemDiscountTotal, 8_000); // 3.000 + 5.000
        assert.equal(s.totalAmount, 72_000);
        assert.equal(s.items[0]?.unitPrice, 15_000);
        assert.equal(s.items[0]?.discountType, "PERCENTAGE");
        assert.equal(s.items[0]?.discountValue, 10);
        assert.equal(s.items[0]?.discount, 3_000);
        assert.equal(s.items[0]?.netSubtotal, 27_000);
        assert.equal(s.items[1]?.netSubtotal, 45_000);
      },
    );

    // 6. Tolak manipulasi harga / diskon dari frontend & batas diskon global kasir
    await recordAsync(
      "Backend menolak manipulasi harga/diskon item dari frontend (400) & bypass batas global kasir (403)",
      async () => {
        const [tamperPrice, tamperDisc, tamperTotal, cashierGlobalBypass] =
          await Promise.all([
            apiJson("/api/sales", {
              method: "POST",
              token: cashierToken,
              body: {
                idempotencyKey: `pd-t1-${stamp}`,
                items: [{ productId: p1Id, quantity: 1, discountedPrice: 1_000 }],
                paymentMethod: "CASH",
                paidAmount: 13_500,
              },
            }),
            apiJson("/api/sales", {
              method: "POST",
              token: cashierToken,
              body: {
                idempotencyKey: `pd-t2-${stamp}`,
                items: [
                  {
                    productId: p1Id,
                    quantity: 1,
                    discountType: "PERCENTAGE",
                    discountValue: 50, // DB is 10%
                  },
                ],
                paymentMethod: "CASH",
                paidAmount: 13_500,
              },
            }),
            apiJson("/api/sales", {
              method: "POST",
              token: cashierToken,
              body: {
                idempotencyKey: `pd-t3-${stamp}`,
                items: [{ productId: p1Id, quantity: 1 }],
                expectedTotal: 5_000,
                paymentMethod: "CASH",
                paidAmount: 13_500,
              },
            }),
            apiJson("/api/sales", {
              method: "POST",
              token: cashierToken,
              body: {
                idempotencyKey: `pd-g403-${stamp}`,
                items: [{ productId: p2Id, quantity: 2 }],
                globalDiscountType: "PERCENTAGE",
                globalDiscountValue: 30, // > max 20% kasir
                paymentMethod: "CASH",
                paidAmount: 90_000,
              },
            }),
          ]);

        assert.equal(tamperPrice.status, 400);
        assert.equal(tamperDisc.status, 400);
        assert.equal(tamperTotal.status, 400);
        assert.equal(cashierGlobalBypass.status, 403);
      },
    );

    // 7. Edit nilai diskon (10% -> 20% pada P1 -> Rp 12.000), kombinasi + diskon global + PPN ON 11%, lalu matikan diskon OFF (kembali harga normal) & cek snapshot transaksi lama immutable
    let comboSaleId = "";
    await recordAsync(
      "Edit nilai diskon -> harga otomatis berubah, kombinasi global + PPN ON 11%, matikan OFF kembali normal, & transaksi lama immutable",
      async () => {
        // Edit P1 jadi 20% (15.000 -> 12.000), aktifkan PPN 11%
        const [u1Edit, ppnOn] = await Promise.all([
          apiJson(`/api/products/${p1Id}`, {
            method: "PUT",
            token: adminToken,
            body: {
              ...p1BasePayload,
              discountEnabled: true,
              discountType: "PERCENTAGE",
              discountValue: 20,
            },
          }),
          apiJson("/api/store-settings", {
            method: "PUT",
            token: adminToken,
            body: {
              ...originalSetting,
              taxEnabled: true,
              taxRate: 11,
              cashierMaxDiscountPercent: 20,
              cashierMaxDiscountAmount: 50_000,
            },
          }),
        ]);
        assert.equal(u1Edit.status, 200);
        assert.equal(ppnOn.status, 200);
        assert.equal(
          (u1Edit.body.data as { discountedPrice: number }).discountedPrice,
          12_000,
        );

        // Beli P2 x 2 (50.000 - 5.000 = 45.000 x 2 = 90.000), diskon global 10% = 9.000 -> 81.000 -> PPN 11% = 8.910 -> Total 89.910 (TRANSFER)
        const comboRes = await apiJson("/api/sales", {
          method: "POST",
          token: cashierToken,
          body: {
            idempotencyKey: `pd-combo-${stamp}`,
            items: [
              {
                productId: p2Id,
                quantity: 2,
                unitPrice: 50_000,
                discountedPrice: 45_000,
                discountType: "FIXED",
                discountValue: 5_000,
              },
            ],
            globalDiscountType: "PERCENTAGE",
            globalDiscountValue: 10,
            expectedTotal: 89_910,
            paymentMethod: "TRANSFER",
            paidAmount: 89_910,
            paymentConfirmed: true,
            referenceNumber: `TRF-PD-${stamp}`,
          },
        });
        assert.equal(comboRes.status, 201);
        const sCombo = comboRes.body.data as {
          id: string;
          subtotal: number;
          itemDiscountTotal: number;
          subtotalAfterItemDiscount: number;
          globalDiscountAmount: number;
          discount: number;
          taxableAmount: number;
          taxEnabled: boolean;
          tax: number;
          totalAmount: number;
        };
        comboSaleId = sCombo.id;
        createdSaleIds.push(sCombo.id);
        assert.equal(sCombo.subtotal, 100_000);
        assert.equal(sCombo.itemDiscountTotal, 10_000);
        assert.equal(sCombo.subtotalAfterItemDiscount, 90_000);
        assert.equal(sCombo.globalDiscountAmount, 9_000);
        assert.equal(sCombo.discount, 19_000);
        assert.equal(sCombo.taxableAmount, 81_000);
        assert.equal(sCombo.taxEnabled, true);
        assert.equal(sCombo.tax, 8_910);
        assert.equal(sCombo.totalAmount, 89_910);

        // Matikan diskon P1 (OFF) -> harga kembali normal Rp 15.000 & transaksi POS DEBIT memakai harga normal
        const p1Off = await apiJson(`/api/products/${p1Id}`, {
          method: "PUT",
          token: adminToken,
          body: {
            ...p1BasePayload,
            discountEnabled: false,
            discountType: "PERCENTAGE",
            discountValue: 20,
          },
        });
        assert.equal(p1Off.status, 200);
        const d1Off = p1Off.body.data as {
          discountEnabled: boolean;
          discountAmount: number;
          discountedPrice: number;
        };
        assert.equal(d1Off.discountEnabled, false);
        assert.equal(d1Off.discountAmount, 0);
        assert.equal(d1Off.discountedPrice, 15_000);

        // Matikan PPN lagi -> beli P1 x 1 dengan DEBIT harus 15.000 (bukan harga diskon lama!)
        await apiJson("/api/store-settings", {
          method: "PUT",
          token: adminToken,
          body: {
            ...originalSetting,
            taxEnabled: false,
            taxRate: 11,
            cashierMaxDiscountPercent: 20,
            cashierMaxDiscountAmount: 50_000,
          },
        });
        const saleOff = await apiJson("/api/sales", {
          method: "POST",
          token: cashierToken,
          body: {
            idempotencyKey: `pd-off-${stamp}`,
            items: [{ productId: p1Id, quantity: 1 }],
            paymentMethod: "DEBIT",
            paidAmount: 15_000,
            paymentConfirmed: true,
            referenceNumber: `DEB-PD-${stamp}`,
          },
        });
        assert.equal(saleOff.status, 201);
        const sOff = saleOff.body.data as {
          id: string;
          itemDiscountTotal: number;
          totalAmount: number;
        };
        createdSaleIds.push(sOff.id);
        assert.equal(sOff.itemDiscountTotal, 0);
        assert.equal(sOff.totalAmount, 15_000);

        // Pastikan riwayat transaksi lama (pctSaleId saat P1=10% & comboSaleId saat PPN=11%) TIDAK berubah
        const oldSaleRes = await apiJson(`/api/sales/${pctSaleId}`, {
          token: adminToken,
        });
        assert.equal(oldSaleRes.status, 200);
        const oldSale = oldSaleRes.body.data as {
          totalAmount: number;
          items: Array<{ discountValue: number; netSubtotal: number }>;
        };
        assert.equal(oldSale.totalAmount, 72_000);
        assert.equal(oldSale.items[0]?.discountValue, 10);
        assert.equal(oldSale.items[0]?.netSubtotal, 27_000);
      },
    );

    // 8. Laporan Penjualan, Laba Kotor setelah diskon, CSV export, & Activity Logs (UPDATE_PRODUCT_DISCOUNT + APPLY_SALE_DISCOUNT)
    await recordAsync(
      "Laporan, laba kotor setelah seluruh diskon, CSV export, & Activity Log UPDATE_PRODUCT_DISCOUNT + APPLY_SALE_DISCOUNT",
      async () => {
        const [
          adminRep,
          cashierRep,
          adminTxCsv,
          adminProdCsv,
          prodLogs,
          saleLogs,
        ] = await Promise.all([
          apiJson("/api/bakery-reports/sales?preset=today", { token: adminToken }),
          apiJson("/api/bakery-reports/sales?preset=today", { token: cashierToken }),
          apiRaw("/api/bakery-reports/export?preset=today&type=transactions", {
            token: adminToken,
          }),
          apiRaw("/api/bakery-reports/export?preset=today&type=products", {
            token: adminToken,
          }),
          apiJson(
            "/api/bakery-activity-logs?action=UPDATE_PRODUCT_DISCOUNT&page=1&pageSize=20",
            { token: adminToken },
          ),
          apiJson(
            "/api/bakery-activity-logs?action=APPLY_SALE_DISCOUNT&page=1&pageSize=10",
            { token: adminToken },
          ),
        ]);

        assert.equal(adminRep.status, 200);
        assert.equal(cashierRep.status, 200);
        assert.equal(adminTxCsv.status, 200);
        assert.equal(adminProdCsv.status, 200);
        assert.equal(prodLogs.status, 200);
        assert.equal(saleLogs.status, 200);

        const aData = adminRep.body.data as {
          summary: {
            totalItemDiscount: number;
            totalGlobalDiscount: number;
            totalDiscount: number;
          };
          transactions: Array<{
            id: string;
            itemDiscountTotal: number;
            globalDiscountAmount: number;
            discount: number;
            netSales: number;
            totalCogs: number | null;
            grossProfit: number | null;
          }>;
        };
        const comboTx = aData.transactions.find((t) => t.id === comboSaleId);
        assert.ok(comboTx);
        assert.equal(comboTx.itemDiscountTotal, 10_000);
        assert.equal(comboTx.globalDiscountAmount, 9_000);
        assert.equal(comboTx.discount, 19_000);
        assert.equal(comboTx.netSales, 81_000);
        assert.equal(comboTx.totalCogs, 40_000);
        assert.equal(comboTx.grossProfit, 41_000);

        const noDiscTx = aData.transactions.find((t) => t.id === noDiscSaleId);
        assert.ok(noDiscTx);
        assert.equal(noDiscTx.discount, 0);

        // CSV kolom lengkap & rahasia HPP terjaga
        assert.ok(adminTxCsv.text.includes("Diskon Item (Rp)"));
        assert.ok(adminTxCsv.text.includes("Diskon Global (Rp)"));
        assert.ok(adminProdCsv.text.includes("Alokasi Diskon Global (Rp)"));
        assert.equal(
          (cashierRep.body.data as { grossProfit: unknown }).grossProfit,
          null,
        );

        const pLogs = prodLogs.body.data as Array<{
          action: string;
          entityId: string | null;
        }>;
        const sLogs = saleLogs.body.data as Array<{
          action: string;
          entityId: string | null;
        }>;
        assert.ok(
          pLogs.some(
            (l) => l.action === "UPDATE_PRODUCT_DISCOUNT" && l.entityId === p1Id,
          ),
        );
        assert.ok(
          sLogs.some(
            (l) => l.action === "APPLY_SALE_DISCOUNT" && l.entityId === comboSaleId,
          ),
        );
      },
    );
  } finally {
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
          cashierMaxDiscountPercent: originalSetting.cashierMaxDiscountPercent,
          cashierMaxDiscountAmount: originalSetting.cashierMaxDiscountAmount,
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
          cashierMaxDiscountPercent: originalSetting.cashierMaxDiscountPercent,
          cashierMaxDiscountAmount: originalSetting.cashierMaxDiscountAmount,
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
  console.log(
    `Hasil Test Fitur Diskon Per Produk & Global: ${passed} lulus, ${failed} gagal.`,
  );

  if (failed > 0) {
    console.error("\nDaftar kegagalan:");
    for (const item of failures) {
      console.error(` - ${item}`);
    }
    process.exit(1);
  }
}

main().catch(async (error) => {
  console.error("[bakery-discount-test] Error fatal:", error);
  await disconnectBakeryPrisma();
  process.exit(1);
});
