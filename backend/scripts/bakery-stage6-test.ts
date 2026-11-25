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
  bakeryExportCsvQuerySchema,
  bakerySalesReportQuerySchema,
} from "../src/modules/bakery-reports/bakery-reports.schema.js";
import { generateCsv, sanitizeCsvText } from "../src/utils/csv.js";
import {
  formatJakartaDate,
  resolveJakartaReportRange,
} from "../src/utils/jakarta-time.js";

/**
 * Integration Test Tahap 6 — Laporan Penjualan, Perhitungan Laba Kotor (HPP Snapshot +
 * Diskon Proporsional), Ekspor CSV (UTF-8 + Anti Formula Injection + RBAC),
 * Log Aktivitas Bakery (Immutable + RBAC), & Penyempurnaan Dashboard.
 *
 * Menggunakan data uji sementara yang dibersihkan otomatis di blok finally
 * sehingga tidak mengubah transaksi produksi maupun database Hotel lama.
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

async function apiRaw(
  endpoint: string,
  options: { method?: string; token?: string | null } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.Cookie = `${AUTH_COOKIE_NAME}=${options.token}`;

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: options.method ?? "GET",
    headers,
  });

  const bytes = new Uint8Array(await res.arrayBuffer());
  const hasUtf8Bom =
    bytes.length >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf;
  const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);

  return {
    status: res.status,
    contentType: res.headers.get("content-type") ?? "",
    contentDisposition: res.headers.get("content-disposition") ?? "",
    hasUtf8Bom,
    text,
  };
}

async function main() {
  await assertTestBackendReady(baseUrl);
  console.log(
    "\n=== INTEGRATION TEST TAHAP 6: LAPORAN, LABA KOTOR, CSV & ACTIVITY LOG ===\n",
  );

  // 1. Unit tests: CSV Formula Injection, Jakarta Time, Zod Schemas
  recordSync("Unit proteksi CSV Formula Injection & UTF-8 BOM", () => {
    assert.equal(sanitizeCsvText("=SUM(A1:A5)"), "'=SUM(A1:A5)");
    assert.equal(sanitizeCsvText("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
    assert.equal(sanitizeCsvText("-2+3"), "'-2+3");
    assert.equal(sanitizeCsvText("@SUM(1,2)"), "'@SUM(1,2)");
    assert.equal(sanitizeCsvText("GANZU BAKERY"), "GANZU BAKERY");

    const csv = generateCsv(["Nama", "Nilai"], [["=1+1", 15000]]);
    assert.ok(csv.startsWith("\uFEFF"));
    assert.ok(csv.includes("\"'=1+1\""));
    assert.ok(csv.includes('"15000"'));
  });

  recordSync("Unit zona waktu Asia/Jakarta & skema Zod laporan", () => {
    const rToday = resolveJakartaReportRange("today");
    assert.equal(rToday.startDate, rToday.endDate);
    const r7 = resolveJakartaReportRange("7d");
    assert.ok(r7.startDate < r7.endDate);

    assert.equal(
      bakerySalesReportQuerySchema.safeParse({ preset: "this_month" }).success,
      true,
    );
    assert.equal(
      bakeryExportCsvQuerySchema.safeParse({
        preset: "custom",
        startDate: "2026-11-01",
        endDate: "2026-11-18",
        type: "products",
      }).success,
      true,
    );
    assert.equal(
      bakerySalesReportQuerySchema.safeParse({ preset: "invalid_preset" })
        .success,
      false,
    );
  });

  await recordAsync("Endpoint laporan & log aktivitas tanpa login ditolak (401)", async () => {
    const [r1, r2, r3] = await Promise.all([
      apiJson("/api/bakery-reports/sales"),
      apiRaw("/api/bakery-reports/export?type=summary"),
      apiJson("/api/bakery-activity-logs"),
    ]);
    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
    assert.equal(r3.status, 401);
  });

  if (!bakeryReady || !adminPassword || !cashierPassword) {
    throw new Error(
      "BAKERY_DATABASE_URL atau password seed tidak tersedia untuk pengujian live Tahap 6.",
    );
  }

  const db = getBakeryPrisma();
  const testStartTime = new Date();

  let adminToken: string | null = null;
  let cashierToken: string | null = null;

  await recordAsync("Login gagal (401) tidak mencatat log LOGIN sukses, sedangkan login Admin & Kasir sukses tercatat", async () => {
    const beforeLogins = await db.activityLog.count({
      where: { action: "LOGIN", createdAt: { gte: testStartTime } },
    });

    const badLogin = await loginCookie(adminEmail, "PasswordSalahBanget123");
    assert.equal(badLogin.status, 401);

    const afterBadLogin = await db.activityLog.count({
      where: { action: "LOGIN", createdAt: { gte: testStartTime } },
    });
    assert.equal(afterBadLogin, beforeLogins);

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

    const afterGoodLogins = await db.activityLog.count({
      where: { action: "LOGIN", createdAt: { gte: testStartTime } },
    });
    assert.ok(afterGoodLogins >= beforeLogins + 2);
  });

  const stamp = Date.now();
  const createdProductIds: string[] = [];
  const createdSaleIds: string[] = [];
  const todayJakarta = formatJakartaDate();

  try {
    const firstCat = await db.category.findFirst({
      where: { isActive: true },
      select: { id: true },
    });
    if (!firstCat) throw new Error("Kategori aktif tidak ditemukan.");

    // Buat 2 produk uji:
    // P1: harga jual 20.000, modal 8.000, stok 20
    // P2: harga jual 10.000, modal 4.000, stok 20
    const [p1Res, p2Res] = await Promise.all([
      apiJson("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: `Report Roti P1 ${stamp}`,
          sku: `GB-RPT1-${stamp}`,
          categoryId: firstCat.id,
          unit: "pcs",
          costPrice: 8000,
          sellingPrice: 20000,
          stock: 20,
          minStock: 5,
          isActive: true,
        },
      }),
      apiJson("/api/products", {
        method: "POST",
        token: adminToken,
        body: {
          name: `Report Kue P2 ${stamp}`,
          sku: `GB-RPT2-${stamp}`,
          categoryId: firstCat.id,
          unit: "pcs",
          costPrice: 4000,
          sellingPrice: 10000,
          stock: 20,
          minStock: 5,
          isActive: true,
        },
      }),
    ]);
    assert.equal(p1Res.status, 201);
    assert.equal(p2Res.status, 201);

    const p1Id = (p1Res.body.data as { id: string }).id;
    const p2Id = (p2Res.body.data as { id: string }).id;
    createdProductIds.push(p1Id, p2Id);

    // 2. Buat transaksi uji dengan diskon + nama pelanggan berisi payload Formula Injection!
    // P1 x2 (40.000) + P2 x1 (10.000) = subtotal 50.000, diskon 5.000 -> Net Sales = 45.000
    // HPP snapshot = 2*8.000 + 1*4.000 = 20.000 -> Laba Kotor = 25.000, Margin = 55.56%
    let saleWithSnapshotId = "";
    await recordAsync("Transaksi POS menyimpan costPriceSnapshot dan mengabaikan transaksi gagal pada log/laporan", async () => {
      // Transaksi gagal (uang kurang) tidak boleh masuk laporan maupun log CREATE_SALE
      const failedSale = await apiJson("/api/sales", {
        method: "POST",
        token: cashierToken,
        body: {
          idempotencyKey: `rpt-fail-${stamp}`,
          items: [{ productId: p1Id, quantity: 1 }],
          paymentMethod: "CASH",
          paidAmount: 1000,
        },
      });
      assert.equal(failedSale.status, 400);

      const okSale = await apiJson("/api/sales", {
        method: "POST",
        token: cashierToken,
        body: {
          idempotencyKey: `rpt-ok-${stamp}`,
          items: [
            { productId: p1Id, quantity: 2 },
            { productId: p2Id, quantity: 1 },
          ],
          discount: 5000,
          paymentMethod: "CASH",
          paidAmount: 50000,
          customerName: `=CMD|' /C calc'!A0_${stamp}`,
        },
      });
      assert.equal(okSale.status, 201);
      saleWithSnapshotId = (okSale.body.data as { id: string }).id;
      createdSaleIds.push(saleWithSnapshotId);

      // Pastikan costPriceSnapshot benar-benar tersimpan di DB
      const savedItems = await db.saleItem.findMany({
        where: { saleId: saleWithSnapshotId },
      });
      assert.equal(savedItems.length, 2);
      assert.ok(savedItems.every((i) => i.costPriceSnapshot !== null));
    });

    // 3. Ubah harga modal P1 setelah transaksi -> buktikan HPP transaksi lama TIDAK berubah!
    await recordAsync("Perubahan harga modal produk saat ini tidak mengubah HPP & laba kotor transaksi lama (snapshot modal)", async () => {
      const updateCost = await apiJson(`/api/products/${p1Id}`, {
        method: "PUT",
        token: adminToken,
        body: {
          name: `Report Roti P1 ${stamp}`,
          sku: `GB-RPT1-${stamp}`,
          categoryId: firstCat.id,
          unit: "pcs",
          costPrice: 19500, // Naik drastis setelah transaksi!
          sellingPrice: 20000,
          stock: 18,
          minStock: 5,
          isActive: true,
        },
      });
      assert.equal(updateCost.status, 200);

      const repRes = await apiJson(
        `/api/bakery-reports/sales?preset=custom&startDate=${todayJakarta}&endDate=${todayJakarta}`,
        { token: adminToken },
      );
      assert.equal(repRes.status, 200);

      const data = repRes.body.data as {
        transactions: Array<{
          id: string;
          netSales: number;
          totalCogs: number | null;
          grossProfit: number | null;
        }>;
        topProducts: Array<{
          productId: string;
          netSales: number;
          totalCogs: number | null;
          grossProfit: number | null;
        }>;
      };

      const txRow = data.transactions.find((t) => t.id === saleWithSnapshotId);
      assert.ok(txRow, "Transaksi uji harus muncul pada laporan hari ini");
      assert.equal(txRow.netSales, 45000);
      assert.equal(txRow.totalCogs, 20000); // Tetap 2*8000 + 1*4000, BUKAN 2*19500!
      assert.equal(txRow.grossProfit, 25000);

      // Verifikasi alokasi diskon proporsional bebas selisih:
      // P1 (40k/50k = 80% * 5k = 4k -> net 36k, cogs 16k -> gp 20k)
      // P2 (10k/50k = 20% * 5k = 1k -> net 9k, cogs 4k -> gp 5k)
      // Total net = 36k + 9k = 45k (0 drift!)
      const p1Stat = data.topProducts.find((p) => p.productId === p1Id);
      const p2Stat = data.topProducts.find((p) => p.productId === p2Id);
      assert.ok(p1Stat && p2Stat);
      assert.equal(p1Stat.netSales, 36000);
      assert.equal(p1Stat.totalCogs, 16000);
      assert.equal(p1Stat.grossProfit, 20000);
      assert.equal(p2Stat.netSales, 9000);
      assert.equal(p2Stat.totalCogs, 4000);
      assert.equal(p2Stat.grossProfit, 5000);
      assert.equal(p1Stat.netSales + p2Stat.netSales, 45000);
    });

    // 4. Penanganan transaksi historis tanpa snapshot & transaksi VOIDED tidak dihitung
    await recordAsync("Transaksi VOIDED tidak dihitung; transaksi historis tanpa costPriceSnapshot ditandai PARTIAL/UNAVAILABLE tanpa mengarang HPP", async () => {
      const adminUser = await db.user.findUnique({
        where: { email: adminEmail },
        select: { id: true },
      });
      if (!adminUser) throw new Error("Admin user tidak ditemukan.");

      // A. Buat transaksi VOIDED (tidak boleh dihitung sebagai penjualan)
      const voidSale = await db.sale.create({
        data: {
          invoiceNumber: `GB-VOID-${stamp}`,
          cashierId: adminUser.id,
          subtotal: 999000,
          discount: 0,
          tax: 0,
          totalAmount: 999000,
          paidAmount: 999000,
          changeAmount: 0,
          paymentMethod: "CASH",
          status: "VOIDED",
          soldAt: new Date(),
        },
        select: { id: true },
      });
      createdSaleIds.push(voidSale.id);

      // B. Buat transaksi historis simulasi tanggal 2025-01-15 dengan costPriceSnapshot = NULL
      const legacyDate = new Date("2025-01-15T10:00:00.000+07:00");
      const legacySale = await db.sale.create({
        data: {
          invoiceNumber: `GB-HIST-${stamp}`,
          cashierId: adminUser.id,
          subtotal: 20000,
          discount: 0,
          tax: 0,
          totalAmount: 20000,
          paidAmount: 20000,
          changeAmount: 0,
          paymentMethod: "QRIS",
          status: "COMPLETED",
          soldAt: legacyDate,
          items: {
            create: {
              productId: p1Id,
              productSku: `GB-RPT1-${stamp}`,
              productName: `Report Roti P1 ${stamp}`,
              unit: "pcs",
              quantity: 1,
              unitPrice: 20000,
              costPrice: 0,
              costPriceSnapshot: null,
              discount: 0,
              subtotal: 20000,
            },
          },
        },
        select: { id: true },
      });
      createdSaleIds.push(legacySale.id);

      // Cek laporan hari ini: transaksi VOIDED tidak boleh muncul!
      const todayRep = await apiJson("/api/bakery-reports/sales?preset=today", {
        token: adminToken,
      });
      assert.equal(todayRep.status, 200);
      const todayTxs = (
        todayRep.body.data as { transactions: Array<{ id: string }> }
      ).transactions;
      assert.equal(
        todayTxs.some((t) => t.id === voidSale.id),
        false,
      );

      // Cek laporan khusus 2025-01-15: grossProfit harus UNAVAILABLE & null (tidak mengarang HPP!)
      const legacyRep = await apiJson(
        "/api/bakery-reports/sales?preset=custom&startDate=2025-01-15&endDate=2025-01-15",
        { token: adminToken },
      );
      assert.equal(legacyRep.status, 200);
      const legacyGp = (
        legacyRep.body.data as {
          grossProfit: {
            status: string;
            totalCogs: number | null;
            grossProfit: number | null;
            warning: string | null;
            missingSnapshotItemsCount: number;
          };
        }
      ).grossProfit;
      assert.equal(legacyGp.status, "UNAVAILABLE");
      assert.equal(legacyGp.totalCogs, null);
      assert.equal(legacyGp.grossProfit, null);
      assert.equal(legacyGp.missingSnapshotItemsCount, 1);
      assert.ok(legacyGp.warning && legacyGp.warning.length > 10);
    });

    // 5. Filter laporan (preset harian, mingguan, bulanan & validasi rentang terbalik) + RBAC Kasir
    await recordAsync("Preset laporan (today/7d/30d/this_month), validasi rentang terbalik (400), & Kasir tidak melihat HPP/laba kotor", async () => {
      const [wRes, mRes, badRange, cashierRep] = await Promise.all([
        apiJson("/api/bakery-reports/sales?preset=7d", { token: adminToken }),
        apiJson("/api/bakery-reports/sales?preset=this_month", {
          token: adminToken,
        }),
        apiJson(
          "/api/bakery-reports/sales?preset=custom&startDate=2026-12-31&endDate=2026-01-01",
          { token: adminToken },
        ),
        apiJson("/api/bakery-reports/sales?preset=today", {
          token: cashierToken,
        }),
      ]);

      assert.equal(wRes.status, 200);
      assert.equal(mRes.status, 200);
      assert.equal(badRange.status, 400);
      assert.equal(cashierRep.status, 200);

      const cData = cashierRep.body.data as {
        scope: string;
        grossProfit: unknown;
        topProducts: Array<{
          totalCogs: unknown;
          grossProfit: unknown;
          marginPercent: unknown;
        }>;
      };
      assert.equal(cData.scope, "CASHIER");
      assert.equal(cData.grossProfit, null);
      for (const p of cData.topProducts) {
        assert.equal(p.totalCogs, null);
        assert.equal(p.grossProfit, null);
        assert.equal(p.marginPercent, null);
      }
    });

    // 6. Ekspor CSV (summary, transactions, products) + Formula Injection + RBAC Admin vs Kasir
    await recordAsync("Ekspor CSV (summary, transactions, products): UTF-8 BOM, Formula Injection ternetralisir, RBAC Admin vs Kasir", async () => {
      const [adminSummaryCsv, adminTxCsv, adminProdCsv, cashierTxCsv, cashierProdCsv] =
        await Promise.all([
          apiRaw(`/api/bakery-reports/export?preset=today&type=summary`, {
            token: adminToken,
          }),
          apiRaw(`/api/bakery-reports/export?preset=today&type=transactions`, {
            token: adminToken,
          }),
          apiRaw(`/api/bakery-reports/export?preset=today&type=products`, {
            token: adminToken,
          }),
          apiRaw(`/api/bakery-reports/export?preset=today&type=transactions`, {
            token: cashierToken,
          }),
          apiRaw(`/api/bakery-reports/export?preset=today&type=products`, {
            token: cashierToken,
          }),
        ]);

      for (const res of [
        adminSummaryCsv,
        adminTxCsv,
        adminProdCsv,
        cashierTxCsv,
        cashierProdCsv,
      ]) {
        assert.equal(res.status, 200);
        assert.ok(res.contentType.includes("text/csv"));
        assert.ok(res.contentDisposition.includes("attachment; filename="));
        assert.equal(res.hasUtf8Bom, true, "Response CSV wajib diawali UTF-8 BOM (EF BB BF)");
        assert.ok(res.text.startsWith("\uFEFF"));
      }

      // Admin CSV wajib memuat kolom HPP & Laba Kotor
      const adminTxHeader = adminTxCsv.text.split("\r\n")[0] ?? "";
      assert.ok(adminTxHeader.includes("HPP (Rp)"));
      assert.ok(adminTxHeader.includes("Laba Kotor (Rp)"));

      // Formula Injection pada nama pelanggan wajib ternetralisir dengan prefix apostrof (')
      assert.ok(adminTxCsv.text.includes(`"'=CMD|' /C calc'!A0_${stamp}"`));
      assert.equal(
        adminTxCsv.text.includes(`"=CMD|' /C calc'!A0_${stamp}"`),
        false,
      );

      // Kasir CSV TIDAK BOLEH memuat HPP, Laba Kotor, atau Harga Modal
      for (const cRes of [cashierTxCsv, cashierProdCsv]) {
        const headerLine = cRes.text.split("\r\n")[0] ?? "";
        assert.equal(headerLine.includes("HPP"), false);
        assert.equal(headerLine.includes("Laba Kotor"), false);
        assert.equal(headerLine.includes("Modal"), false);
      }
    });

    // 7. Log Aktivitas Bakery: filter, pagination, detail, RBAC Kasir, & LOGOUT tercatat
    await recordAsync("Log Aktivitas Bakery: filter, pagination, detail, RBAC Kasir ditolak akses log Admin (403), & LOGOUT tercatat", async () => {
      const [adminLogs, filtersRes, cashierLogs] = await Promise.all([
        apiJson(
          `/api/bakery-activity-logs?startDate=${todayJakarta}&endDate=${todayJakarta}&page=1&pageSize=10`,
          { token: adminToken },
        ),
        apiJson("/api/bakery-activity-logs/filters", { token: adminToken }),
        apiJson("/api/bakery-activity-logs?page=1&pageSize=10", {
          token: cashierToken,
        }),
      ]);

      assert.equal(adminLogs.status, 200);
      assert.equal(filtersRes.status, 200);
      assert.equal(cashierLogs.status, 200);

      const adminRows = adminLogs.body.data as Array<{
        id: string;
        action: string;
        user: { role: string };
      }>;
      assert.ok(adminRows.length > 0);
      assert.ok(adminLogs.body.meta?.totalPages);

      // Cari log Admin (mis. CREATE_PRODUCT atau UPDATE_PRODUCT)
      const adminOnlyLog = adminRows.find(
        (row) => row.action === "CREATE_PRODUCT" || row.action === "UPDATE_PRODUCT",
      );
      assert.ok(adminOnlyLog, "Log aktivitas pembuatan/edit produk Admin harus tercatat");

      // Admin dapat melihat detail log (200), Kasir ditolak melihat detail log Admin (403)
      const [adminDetail, cashierForbiddenDetail, cashierForbiddenAction] =
        await Promise.all([
          apiJson(`/api/bakery-activity-logs/${adminOnlyLog.id}`, {
            token: adminToken,
          }),
          apiJson(`/api/bakery-activity-logs/${adminOnlyLog.id}`, {
            token: cashierToken,
          }),
          apiJson(`/api/bakery-activity-logs?action=UPDATE_PRODUCT`, {
            token: cashierToken,
          }),
        ]);
      assert.equal(adminDetail.status, 200);
      assert.equal(cashierForbiddenDetail.status, 403);
      assert.equal(cashierForbiddenAction.status, 403);

      // Seluruh log yang diterima Kasir harus hanya aktivitas operasional miliknya (LOGIN/LOGOUT/CREATE_SALE)
      const cashierRows = cashierLogs.body.data as Array<{
        action: string;
        user: { role: string };
      }>;
      for (const row of cashierRows) {
        assert.equal(row.user.role, "CASHIER");
        assert.ok(["LOGIN", "LOGOUT", "CREATE_SALE"].includes(row.action));
      }

      // Uji LOGOUT tercatat pada activity_logs
      const beforeLogouts = await db.activityLog.count({
        where: { action: "LOGOUT", createdAt: { gte: testStartTime } },
      });
      const logoutRes = await apiJson("/api/auth/logout", {
        method: "POST",
        token: cashierToken,
      });
      assert.equal(logoutRes.status, 200);

      const afterLogouts = await db.activityLog.count({
        where: { action: "LOGOUT", createdAt: { gte: testStartTime } },
      });
      assert.equal(afterLogouts, beforeLogouts + 1);
    });

    // 8. Dashboard Summary Tahap 6 (Admin dapat grossProfit + lowStockAlerts; Kasir grossProfit = null)
    await recordAsync("Dashboard summary menampilkan laba kotor untuk Admin dan menyembunyikannya untuk Kasir", async () => {
      // Login ulang kasir karena barusan logout
      const reLogin = await loginCookie(cashierEmail, cashierPassword);
      assert.equal(reLogin.status, 200);
      cashierToken = reLogin.token;

      const [adminDash, cashierDash] = await Promise.all([
        apiJson("/api/sales/dashboard-summary?days=7", { token: adminToken }),
        apiJson("/api/sales/dashboard-summary?days=7", { token: cashierToken }),
      ]);

      assert.equal(adminDash.status, 200);
      assert.equal(cashierDash.status, 200);

      const aData = adminDash.body.data as {
        grossProfit: { status: string } | null;
        lowStockAlerts: unknown[];
        dailyTrend: unknown[];
      };
      const cData = cashierDash.body.data as {
        grossProfit: unknown;
      };

      assert.ok(aData.grossProfit !== null);
      assert.ok(Array.isArray(aData.lowStockAlerts));
      assert.equal(aData.dailyTrend.length, 7);
      assert.equal(cData.grossProfit, null);
    });
  } finally {
    // Cleanup bersih seluruh data uji sementara (transaksi, produk, mutasi, & log uji)
    await db.$transaction(async (tx) => {
      if (createdSaleIds.length > 0) {
        await tx.activityLog.deleteMany({
          where: { entityId: { in: createdSaleIds } },
        });
        await tx.stockMovement.deleteMany({
          where: { referenceType: "SALE", referenceId: { in: createdSaleIds } },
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

      // Bersihkan log LOGIN/LOGOUT sementara yang tercipta selama skrip pengujian ini
      await tx.activityLog.deleteMany({
        where: {
          action: { in: ["LOGIN", "LOGOUT"] },
          createdAt: { gte: testStartTime },
        },
      });
    });
    await disconnectBakeryPrisma();
  }

  console.log("\n==============================================================");
  console.log(`Hasil Integration Test Tahap 6: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    console.error("\nDaftar kegagalan:");
    for (const item of failures) {
      console.error(` - ${item}`);
    }
    process.exit(1);
  }
}

main().catch(async (error) => {
  console.error("[bakery-stage6-test] Error fatal:", error);
  await disconnectBakeryPrisma();
  process.exit(1);
});
