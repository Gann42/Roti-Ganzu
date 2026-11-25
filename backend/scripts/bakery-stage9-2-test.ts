import "./_bakery-test-env.js";

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { assertTestBackendReady } from "./_bakery-test-env.js";
import { parseStrictCorsOrigins } from "../src/config/env.js";
import {
  disconnectBakeryPrisma,
  getBakeryPrisma,
} from "../src/lib/bakery-prisma.js";
import {
  jakartaDateBoundsToUtc,
  jakartaStartOfTodayUtc,
} from "../src/utils/jakarta-time.js";

/**
 * Automated Verification Test — GANZU BAKERY POS Stage 9.2 (Production Hardening)
 *
 * Menguji seluruh perbaikan Stage 9.2 secara end-to-end khusus pada BAKERY_TEST_DATABASE_URL:
 * - Bagian A: Database fail-fast (tanpa fallback ke Hotel DB)
 * - Bagian B: Trust proxy & login rate limiter (anti X-Forwarded-For spoofing, tidak mengunci pengguna sah)
 * - Bagian C: Isolasi route API legacy Hotel (404 default)
 * - Bagian D: Inventory RBAC untuk CASHIER (hanya FINISHED_GOOD, tanpa supplierId/costPrice/unitCost)
 * - Bagian E: Timezone WIB (Asia/Jakarta UTC+07:00) pada filter tanggal Sales & Inventory
 * - Bagian F: SaleDTO mempertahankan null ketika costPriceSnapshot tidak tersedia
 * - Bagian G: Cookie & CORS strict validation (no wildcard, exact origin match)
 */

const BASE_URL = (
  process.env.BAKERY_TEST_BASE_URL ??
  process.env.API_BASE_URL ??
  "http://localhost:4000"
).replace(/\/+$/, "");

const ADMIN_EMAIL =
  process.env.BAKERY_TEST_ADMIN_EMAIL ?? "admin@ganzubakery.local";
const ADMIN_PASSWORD =
  process.env.BAKERY_SEED_ADMIN_PASSWORD ??
  process.env.SEED_ADMIN_PASSWORD ??
  "";
const CASHIER_EMAIL =
  process.env.BAKERY_TEST_CASHIER_EMAIL ?? "kasir@ganzubakery.local";
const CASHIER_PASSWORD =
  process.env.BAKERY_SEED_CASHIER_PASSWORD ??
  process.env.SEED_RECEPTIONIST_PASSWORD ??
  "";

interface ApiResponseBody {
  success?: boolean;
  message?: string;
  data?: unknown;
  meta?: Record<string, unknown>;
}

let passed = 0;
let failed = 0;

async function recordAsync(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (error) {
    failed += 1;
    console.error(
      `  [FAIL] ${name}:`,
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function apiRequest(
  reqPath: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
) {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(options.headers ?? {}),
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${BASE_URL}${reqPath}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const body = (await res.json().catch(() => ({}))) as ApiResponseBody;
  return { status: res.status, headers: res.headers, body };
}

async function loginForCookie(email: string, password: string) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });

  const setCookie = res.headers.get("set-cookie") ?? "";
  const tokenMatch = /ganzu_bakery_session=([^;]+)/.exec(setCookie);
  const body = (await res.json().catch(() => ({}))) as ApiResponseBody;

  return {
    status: res.status,
    setCookie,
    token: tokenMatch?.[1] ?? "",
    body,
  };
}

async function main() {
  console.log("=== GANZU BAKERY STAGE 9.2 — PRODUCTION HARDENING TEST ===");
  await assertTestBackendReady(BASE_URL);

  assert.ok(
    ADMIN_PASSWORD && CASHIER_PASSWORD,
    "Password seed Admin & Kasir wajib tersedia di environment testing.",
  );

  const db = getBakeryPrisma();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();

  const createdProductIds: string[] = [];
  const createdSaleIds: string[] = [];
  const createdMovementIds: string[] = [];
  let createdSupplierId: string | null = null;
  let createdCategoryId: string | null = null;

  try {
    const adminLogin = await loginForCookie(ADMIN_EMAIL, ADMIN_PASSWORD);
    const cashierLogin = await loginForCookie(CASHIER_EMAIL, CASHIER_PASSWORD);
    assert.equal(adminLogin.status, 200);
    assert.equal(cashierLogin.status, 200);

    // 1. BAGIAN A — Database Fail-Fast (no silent fallback to Hotel DB)
    await recordAsync(
      "Bagian A: Startup backend gagal cepat (fail-fast) bila BAKERY_DATABASE_URL kosong pada mode live (tanpa fallback Hotel DB)",
      async () => {
        const backendDir = path.resolve(
          path.dirname(fileURLToPath(import.meta.url)),
          "..",
        );
        const child = spawnSync(
          process.execPath,
          ["--import", "tsx", "src/server.ts"],
          {
            cwd: backendDir,
            env: {
              ...process.env,
              BAKERY_DB_TARGET: "live",
              BAKERY_DATABASE_URL: "",
              BAKERY_TEST_DATABASE_URL: "",
              PORT: "4099",
            },
            encoding: "utf8",
            timeout: 15_000,
          },
        );
        assert.notEqual(
          child.status,
          0,
          "Backend seharusnya exit non-zero bila BAKERY_DATABASE_URL kosong.",
        );
        const combinedOutput = `${child.stdout ?? ""}\n${child.stderr ?? ""}`;
        assert.match(combinedOutput, /BAKERY_DATABASE_URL/i);
        assert.doesNotMatch(
          combinedOutput,
          /postgresql:\/\//i,
          "Output error startup tidak boleh mencetak connection string.",
        );
      },
    );

    await recordAsync(
      "Bagian A: GET /api/v1/health/database selalu menggunakan databaseMode=ganzu-bakery (bukan hotel-readonly-fallback)",
      async () => {
        const res = await apiRequest("/api/v1/health/database");
        assert.equal(res.status, 200);
        const data = res.body.data as {
          status?: string;
          databaseMode?: string;
          bakeryDbTarget?: string;
        };
        assert.equal(data.status, "up");
        assert.equal(data.databaseMode, "ganzu-bakery");
        assert.equal(data.bakeryDbTarget, "test");
      },
    );

    // 2. BAGIAN B — Trust Proxy & Rate Limiter
    await recordAsync(
      "Bagian B: Login rate limit memblokir brute-force meski header X-Forwarded-For di-spoof & tidak mengunci user sah",
      async () => {
        const probeEmail = `rl-probe-${suffix.toLowerCase()}@invalid.local`;
        let blockedAt = -1;
        let retryAfterHeader: string | null = null;
        let rateLimitHeader: string | null = null;

        for (let attempt = 1; attempt <= 12; attempt += 1) {
          const res = await apiRequest("/api/auth/login", {
            method: "POST",
            headers: {
              // Simulasi spoofing IP yang berubah-ubah di setiap request
              "X-Forwarded-For": `203.0.113.${attempt}`,
            },
            body: {
              email: probeEmail,
              password: "WrongPassword123",
            },
          });

          if (res.status === 429) {
            blockedAt = attempt;
            retryAfterHeader = res.headers.get("retry-after");
            rateLimitHeader = res.headers.get("x-ratelimit-limit");
            break;
          }
          assert.equal(
            res.status,
            401,
            `Percobaan gagal ke-${attempt} harus 401 sebelum limit tercapai.`,
          );
        }

        assert.equal(
          blockedAt,
          11,
          `Rate limit per akun seharusnya aktif pada percobaan ke-11 (aktual: ${blockedAt}).`,
        );
        assert.ok(retryAfterHeader, "Header Retry-After wajib ada saat 429.");
        assert.equal(rateLimitHeader, "10");

        // Pastikan pengguna sah (Admin & Kasir) tetap dapat login sukses tanpa terkunci
        const legitAdmin = await loginForCookie(ADMIN_EMAIL, ADMIN_PASSWORD);
        const legitCashier = await loginForCookie(
          CASHIER_EMAIL,
          CASHIER_PASSWORD,
        );
        assert.equal(legitAdmin.status, 200);
        assert.equal(legitCashier.status, 200);
      },
    );

    // 3. BAGIAN C — Legacy Hotel API Routes Isolation
    await recordAsync(
      "Bagian C: Seluruh endpoint legacy Hotel mengembalikan 404 pada runtime GANZU BAKERY (termasuk untuk token ADMIN)",
      async () => {
        const legacyEndpoints = [
          "/api/rooms",
          "/api/room-types",
          "/api/guests",
          "/api/reservations",
          "/api/payments",
          "/api/invoices",
          "/api/check-in",
          "/api/check-out",
          "/api/dashboard",
          "/api/activity-logs",
          "/api/reports",
          "/api/v1/admin/users",
          "/api/v1/rooms",
          "/api/v1/guests",
          "/api/v1/reservations",
        ];

        for (const ep of legacyEndpoints) {
          const res = await apiRequest(ep, { token: adminLogin.token });
          assert.equal(
            res.status,
            404,
            `Endpoint legacy ${ep} wajib 404 (aktual: ${res.status}).`,
          );
        }

        // Root discovery endpoint tidak boleh mempublikasikan route legacy Hotel
        const root = await apiRequest("/");
        assert.equal(root.status, 200);
        const rootData = root.body.data as Record<string, unknown>;
        assert.equal("dashboard" in rootData, false);
        assert.equal("activityLogs" in rootData, false);
        assert.equal("reports" in rootData, false);
      },
    );

    // Siapkan data uji sementara di BAKERY_TEST_DATABASE_URL untuk Bagian D, E, F
    const cat = await db.category.create({
      data: {
        name: `QA92 Cat ${suffix}`,
        slug: `qa92-cat-${suffix.toLowerCase()}`,
        isActive: true,
      },
    });
    createdCategoryId = cat.id;

    const sup = await db.supplier.create({
      data: {
        name: `QA92 Supplier ${suffix}`,
        phone: "081200009992",
        isActive: true,
      },
    });
    createdSupplierId = sup.id;

    const fgProduct = await db.product.create({
      data: {
        sku: `QA92-FG-${suffix}`,
        name: `QA92 Roti Jadi ${suffix}`,
        categoryId: cat.id,
        supplierId: sup.id,
        productType: "FINISHED_GOOD",
        unit: "pcs",
        costPrice: 12000,
        sellingPrice: 25000,
        stock: 10,
        minStock: 12, // Sengaja low stock agar masuk alerts
        isActive: true,
      },
    });
    createdProductIds.push(fgProduct.id);

    const fgZeroCost = await db.product.create({
      data: {
        sku: `QA92-FG0-${suffix}`,
        name: `QA92 Roti Tanpa Modal ${suffix}`,
        categoryId: cat.id,
        productType: "FINISHED_GOOD",
        unit: "pcs",
        costPrice: 0,
        sellingPrice: 18000,
        stock: 10,
        minStock: 2,
        isActive: true,
      },
    });
    createdProductIds.push(fgZeroCost.id);

    const rawProduct = await db.product.create({
      data: {
        sku: `QA92-RAW-${suffix}`,
        name: `QA92 Tepung Baku ${suffix}`,
        categoryId: cat.id,
        supplierId: sup.id,
        productType: "RAW_MATERIAL",
        unit: "gram",
        costPrice: 25,
        sellingPrice: 0,
        stock: 5,
        minStock: 50, // Sengaja low stock agar menguji kebocoran alert
        isActive: true,
      },
    });
    createdProductIds.push(rawProduct.id);

    const adminUser = await db.user.findFirstOrThrow({
      where: { email: { equals: ADMIN_EMAIL, mode: "insensitive" } },
      select: { id: true },
    });

    // Mutasi stok untuk FG dan RAW pada batas pergantian hari WIB:
    // 2026-11-17T17:30:00.000Z === 2026-11-18 00:30:00 WIB (hari 18 Nov WIB, tapi 17 Nov UTC!)
    const wibMidnightEdge = new Date("2026-11-17T17:30:00.000Z");

    const fgMov = await db.stockMovement.create({
      data: {
        productId: fgProduct.id,
        supplierId: sup.id,
        type: "IN",
        quantity: 5,
        stockBefore: 5,
        stockAfter: 10,
        unitCost: 12000,
        notes: `QA92 FG Movement ${suffix}`,
        createdBy: adminUser.id,
        createdAt: wibMidnightEdge,
      },
    });
    createdMovementIds.push(fgMov.id);

    const rawMov = await db.stockMovement.create({
      data: {
        productId: rawProduct.id,
        supplierId: sup.id,
        type: "IN",
        quantity: 5,
        stockBefore: 0,
        stockAfter: 5,
        unitCost: 25,
        notes: `QA92 RAW Movement ${suffix}`,
        createdBy: adminUser.id,
        createdAt: wibMidnightEdge,
      },
    });
    createdMovementIds.push(rawMov.id);

    // 4. BAGIAN D — Inventory RBAC (CASHIER vs ADMIN)
    await recordAsync(
      "Bagian D: CASHIER hanya melihat FINISHED_GOOD di inventory/overview, movements, & dashboard alerts tanpa supplierId/costPrice/unitCost",
      async () => {
        const cashierOverview = await apiRequest(
          `/api/inventory/overview?q=${encodeURIComponent(`QA92`)}&pageSize=50`,
          { token: cashierLogin.token },
        );
        assert.equal(cashierOverview.status, 200);
        const ovData = cashierOverview.body.data as {
          products: Array<{
            id: string;
            costPrice: number | null;
            supplier: unknown;
          }>;
          alerts: Array<{ id: string }>;
        };
        assert.ok(ovData.products.some((p) => p.id === fgProduct.id));
        assert.equal(
          ovData.products.some((p) => p.id === rawProduct.id),
          false,
          "RAW_MATERIAL tidak boleh tampil di inventory overview CASHIER.",
        );
        assert.equal(
          ovData.alerts.some((a) => a.id === rawProduct.id),
          false,
          "RAW_MATERIAL tidak boleh tampil di inventory alerts CASHIER.",
        );
        for (const p of ovData.products) {
          assert.equal(p.costPrice, null);
          assert.equal(p.supplier, null);
        }

        const cashierMov = await apiRequest(
          `/api/inventory/movements?q=${encodeURIComponent(`QA92`)}&pageSize=50`,
          { token: cashierLogin.token },
        );
        assert.equal(cashierMov.status, 200);
        const movRows = cashierMov.body.data as Array<{
          id: string;
          productId: string;
          supplierId: string | null;
          supplier: unknown;
          unitCost: number | null;
        }>;
        const foundFgMov = movRows.find((m) => m.id === fgMov.id);
        assert.ok(foundFgMov, "Mutasi FINISHED_GOOD tetap terlihat oleh CASHIER.");
        assert.equal(foundFgMov.supplierId, null, "supplierId harus null untuk CASHIER.");
        assert.equal(foundFgMov.supplier, null);
        assert.equal(foundFgMov.unitCost, null);
        assert.equal(
          movRows.some((m) => m.id === rawMov.id),
          false,
          "Mutasi RAW_MATERIAL tidak boleh terlihat oleh CASHIER.",
        );

        const cashierDash = await apiRequest("/api/sales/dashboard-summary", {
          token: cashierLogin.token,
        });
        assert.equal(cashierDash.status, 200);
        const dashData = cashierDash.body.data as {
          lowStockAlerts: Array<{ id: string }>;
        };
        assert.equal(
          dashData.lowStockAlerts.some((a) => a.id === rawProduct.id),
          false,
          "RAW_MATERIAL tidak boleh tampil di dashboard lowStockAlerts CASHIER.",
        );

        // ADMIN tetap melihat lengkap (FINISHED_GOOD + RAW_MATERIAL + supplierId + unitCost)
        const adminOverview = await apiRequest(
          `/api/inventory/overview?q=${encodeURIComponent(`QA92`)}&pageSize=50`,
          { token: adminLogin.token },
        );
        assert.equal(adminOverview.status, 200);
        const adminOvData = adminOverview.body.data as {
          products: Array<{ id: string; costPrice: number | null }>;
        };
        assert.ok(adminOvData.products.some((p) => p.id === fgProduct.id));
        assert.ok(adminOvData.products.some((p) => p.id === rawProduct.id));

        const adminMov = await apiRequest(
          `/api/inventory/movements?q=${encodeURIComponent(`QA92`)}&pageSize=50`,
          { token: adminLogin.token },
        );
        assert.equal(adminMov.status, 200);
        const adminMovRows = adminMov.body.data as Array<{
          id: string;
          supplierId: string | null;
          unitCost: number | null;
        }>;
        const adminRawMov = adminMovRows.find((m) => m.id === rawMov.id);
        assert.ok(adminRawMov);
        assert.equal(adminRawMov.supplierId, sup.id);
        assert.equal(adminRawMov.unitCost, 25);
      },
    );

    // 5. BAGIAN E — Timezone WIB (Asia/Jakarta UTC+07:00)
    await recordAsync(
      "Bagian E: Helper & filter tanggal Sales serta Inventory konsisten menggunakan Asia/Jakarta (UTC+07:00) pada batas pergantian hari WIB",
      async () => {
        const bounds = jakartaDateBoundsToUtc("2026-11-18", "2026-11-18");
        assert.ok(bounds?.gte && bounds?.lte);
        assert.equal(bounds.gte.toISOString(), "2026-11-17T17:00:00.000Z");
        assert.equal(bounds.lte.toISOString(), "2026-11-18T16:59:59.999Z");

        const todayStart = jakartaStartOfTodayUtc(
          new Date("2026-11-17T18:15:00.000Z"), // 2026-11-18 01:15 WIB
        );
        assert.equal(todayStart.toISOString(), "2026-11-17T17:00:00.000Z");

        // Buat sale sementara pada 2026-11-17T17:30:00.000Z (= 2026-11-18 00:30 WIB)
        const wibSale = await db.sale.create({
          data: {
            invoiceNumber: `GB-QA92-${suffix}`,
            cashierId: adminUser.id,
            subtotal: 25000,
            discount: 0,
            tax: 0,
            totalAmount: 25000,
            paidAmount: 25000,
            changeAmount: 0,
            paymentMethod: "CASH",
            status: "COMPLETED",
            soldAt: wibMidnightEdge,
            items: {
              create: {
                productId: fgProduct.id,
                productSku: fgProduct.sku,
                productName: fgProduct.name,
                unit: fgProduct.unit,
                quantity: 1,
                unitPrice: 25000,
                costPrice: 12000,
                costPriceSnapshot: 12000,
                discount: 0,
                subtotal: 25000,
              },
            },
          },
        });
        createdSaleIds.push(wibSale.id);

        // Filter 2026-11-18 WIB harus menemukan transaksi 00:30 WIB tersebut
        const salesNov18 = await apiRequest(
          `/api/sales?startDate=2026-11-18&endDate=2026-11-18&q=${encodeURIComponent(wibSale.invoiceNumber)}`,
          { token: adminLogin.token },
        );
        assert.equal(salesNov18.status, 200);
        const rows18 = salesNov18.body.data as Array<{ id: string }>;
        assert.equal(
          rows18.some((s) => s.id === wibSale.id),
          true,
          "Transaksi 00:30 WIB (17:30Z) wajib masuk filter 2026-11-18 WIB.",
        );

        // Filter 2026-11-17 WIB TIDAK boleh menyertakan transaksi 2026-11-18 00:30 WIB
        const salesNov17 = await apiRequest(
          `/api/sales?startDate=2026-11-17&endDate=2026-11-17&q=${encodeURIComponent(wibSale.invoiceNumber)}`,
          { token: adminLogin.token },
        );
        assert.equal(salesNov17.status, 200);
        const rows17 = salesNov17.body.data as Array<{ id: string }>;
        assert.equal(
          rows17.some((s) => s.id === wibSale.id),
          false,
          "Transaksi 2026-11-18 00:30 WIB tidak boleh bocor ke filter 2026-11-17 WIB.",
        );

        // Inventory movements dengan tanggal yang sama
        const movNov18 = await apiRequest(
          `/api/inventory/movements?startDate=2026-11-18&endDate=2026-11-18&q=${encodeURIComponent(`QA92 FG Movement ${suffix}`)}`,
          { token: adminLogin.token },
        );
        assert.equal(movNov18.status, 200);
        assert.equal(
          (movNov18.body.data as Array<{ id: string }>).some(
            (m) => m.id === fgMov.id,
          ),
          true,
        );

        const movNov17 = await apiRequest(
          `/api/inventory/movements?startDate=2026-11-17&endDate=2026-11-17&q=${encodeURIComponent(`QA92 FG Movement ${suffix}`)}`,
          { token: adminLogin.token },
        );
        assert.equal(movNov17.status, 200);
        assert.equal(
          (movNov17.body.data as Array<{ id: string }>).some(
            (m) => m.id === fgMov.id,
          ),
          false,
        );
      },
    );

    // 6. BAGIAN F — SaleDTO preserves null when costPriceSnapshot is null
    await recordAsync(
      "Bagian F: SaleDTO mempertahankan costPrice=null ketika costPriceSnapshot belum tersedia (tidak mengarang 0)",
      async () => {
        const res = await apiRequest("/api/sales", {
          method: "POST",
          token: adminLogin.token,
          body: {
            items: [{ productId: fgZeroCost.id, quantity: 1 }],
            paymentMethod: "CASH",
            paidAmount: 20000,
            idempotencyKey: `qa92-zero-cost-${suffix}`,
          },
        });
        assert.equal(res.status, 201);
        const created = res.body.data as {
          id: string;
          items: Array<{ costPrice: number | null }>;
        };
        createdSaleIds.push(created.id);
        assert.equal(
          created.items[0]?.costPrice,
          null,
          "SaleDTO.items[0].costPrice wajib null saat costPriceSnapshot=null.",
        );

        const detail = await apiRequest(`/api/sales/${created.id}`, {
          token: adminLogin.token,
        });
        assert.equal(detail.status, 200);
        const detailData = detail.body.data as {
          items: Array<{ costPrice: number | null }>;
        };
        assert.equal(detailData.items[0]?.costPrice, null);
      },
    );

    // 7. BAGIAN G — Cookie & CORS Hardening
    await recordAsync(
      "Bagian G: Validasi CORS menolak wildcard (*) & non-HTTPS di production, serta menolak origin tak terdaftar di runtime",
      async () => {
        assert.throws(() => parseStrictCorsOrigins("*", "production"));
        assert.throws(() => parseStrictCorsOrigins("*", "development"));
        assert.throws(() =>
          parseStrictCorsOrigins("https://*.ganzubakery.com", "production"),
        );
        assert.throws(() =>
          parseStrictCorsOrigins("http://ganzubakery.com", "production"),
        );
        assert.deepEqual(
          parseStrictCorsOrigins("https://ganzubakery.com/", "production"),
          ["https://ganzubakery.com"],
        );

        // Allowed origin receives ACAO + ACAC
        const allowed = await apiRequest("/api/health", {
          headers: { Origin: "http://localhost:3000" },
        });
        assert.equal(allowed.status, 200);
        assert.equal(
          allowed.headers.get("access-control-allow-origin"),
          "http://localhost:3000",
        );
        assert.equal(
          allowed.headers.get("access-control-allow-credentials"),
          "true",
        );

        // Unauthorized origin does NOT receive ACAO
        const blocked = await apiRequest("/api/health", {
          headers: { Origin: "https://untrusted.attacker.invalid" },
        });
        assert.equal(blocked.status, 200);
        assert.equal(blocked.headers.get("access-control-allow-origin"), null);

        // Cookie flags
        assert.match(adminLogin.setCookie, /HttpOnly/i);
        assert.match(adminLogin.setCookie, /Path=\//i);
        assert.match(adminLogin.setCookie, /SameSite=(Lax|Strict|None)/i);
      },
    );
  } finally {
    // Cleanup 100% data uji sementara di BAKERY_TEST_DATABASE_URL
    if (createdSaleIds.length > 0) {
      await db.stockMovement
        .deleteMany({
          where: {
            referenceType: "SALE",
            referenceId: { in: createdSaleIds },
          },
        })
        .catch(() => undefined);
      await db.activityLog
        .deleteMany({
          where: {
            entity: "sales",
            entityId: { in: createdSaleIds },
          },
        })
        .catch(() => undefined);
      await db.salePayment
        .deleteMany({ where: { saleId: { in: createdSaleIds } } })
        .catch(() => undefined);
      await db.saleItem
        .deleteMany({ where: { saleId: { in: createdSaleIds } } })
        .catch(() => undefined);
      await db.sale
        .deleteMany({ where: { id: { in: createdSaleIds } } })
        .catch(() => undefined);
    }
    if (createdMovementIds.length > 0) {
      await db.stockMovement
        .deleteMany({ where: { id: { in: createdMovementIds } } })
        .catch(() => undefined);
    }
    if (createdProductIds.length > 0) {
      await db.stockMovement
        .deleteMany({ where: { productId: { in: createdProductIds } } })
        .catch(() => undefined);
      await db.product
        .deleteMany({ where: { id: { in: createdProductIds } } })
        .catch(() => undefined);
    }
    if (createdSupplierId) {
      await db.supplier
        .deleteMany({ where: { id: createdSupplierId } })
        .catch(() => undefined);
    }
    if (createdCategoryId) {
      await db.category
        .deleteMany({ where: { id: createdCategoryId } })
        .catch(() => undefined);
    }

    await disconnectBakeryPrisma();
  }

  console.log(`\n=== RINGKASAN STAGE 9.2: ${passed} PASS, ${failed} FAIL ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

void main();
