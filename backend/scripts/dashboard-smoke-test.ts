import assert from "node:assert/strict";

import "../src/config/env.js";

/**
 * Smoke test Dashboard Overview & Activity Logs (Tahap 10).
 * Menguji API /api/dashboard dan /api/activity-logs dengan RBAC ADMIN & RECEPTIONIST.
 */

const baseUrl =
  process.env.DASHBOARD_TEST_BASE_URL ??
  process.env.AUTH_TEST_BASE_URL ??
  "http://localhost:4000";

const adminEmail = "admin@pohoninn.local";
const receptionistEmail = "resepsionis@pohoninn.local";
const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const receptionistPassword = process.env.SEED_RECEPTIONIST_PASSWORD;

if (!adminPassword || !receptionistPassword) {
  throw new Error(
    "SEED_ADMIN_PASSWORD dan SEED_RECEPTIONIST_PASSWORD wajib tersedia untuk smoke test.",
  );
}

interface ApiBody<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  meta?: Record<string, unknown>;
  errors?: unknown;
}

interface RequestResult<T = unknown> {
  status: number;
  body: ApiBody<T>;
}

let passed = 0;
let failed = 0;
const failures: string[] = [];

function record(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${passed + failed}. ${name}`);
  } catch (error) {
    failed += 1;
    failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    console.error(`FAIL ${passed + failed}. ${name}`);
    if (error instanceof assert.AssertionError) {
      console.error(`  Expected: ${JSON.stringify(error.expected)}`);
      console.error(`  Actual:   ${JSON.stringify(error.actual)}`);
    } else {
      console.error(`  ${error}`);
    }
  }
}

async function login(email: string, pass: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: pass }),
  });

  const cookieHeader = res.headers.get("set-cookie") ?? "";
  const match = cookieHeader.match(/pohoninn_session=([^;]+)/);
  if (!match || !match[1]) {
    throw new Error(`Gagal login untuk ${email}: ${cookieHeader}`);
  }
  return match[1];
}

async function apiRequest<T = unknown>(
  path: string,
  token?: string,
): Promise<RequestResult<T>> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (token) {
    headers.Cookie = `pohoninn_session=${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: "GET",
    headers,
  });

  const body = (await res.json().catch(() => ({}))) as ApiBody<T>;
  return { status: res.status, body };
}

async function main() {
  console.log(`\n=== MEMULAI SMOKE TEST DASHBOARD & ACTIVITY LOGS (TAHAP 10) ===\n`);

  const [adminToken, receptionistToken] = await Promise.all([
    login(adminEmail, adminPassword),
    login(receptionistEmail, receptionistPassword),
  ]);

  // 1. Akses tanpa token
  const unauthRes = await apiRequest("/api/dashboard");
  record("Akses GET /api/dashboard tanpa token ditolak (401)", () => {
    assert.equal(unauthRes.status, 401);
  });

  // 2. Akses Resepsionis
  const recepRes = await apiRequest<Record<string, unknown>>(
    "/api/dashboard",
    receptionistToken,
  );
  record("Resepsionis dapat mengakses GET /api/dashboard (200)", () => {
    assert.equal(recepRes.status, 200);
    assert.equal(recepRes.body.success, true);
    assert.ok(recepRes.body.data);
  });

  const recepData = recepRes.body.data as {
    stats?: {
      totalRooms: number;
      availableRooms: number;
      occupiedRooms: number;
      totalReservations: number;
      inHouseGuests: number;
    };
    roomStatus?: Record<string, number>;
    reservationTrend?: Array<{ date: string; total: number }>;
    recentReservations?: Array<unknown>;
    revenue?: unknown;
    revenueTrend?: unknown;
    recentActivities?: unknown;
  };

  record("Resepsionis menerima data statistik operasional kamar dan reservasi", () => {
    assert.ok(recepData.stats, "stats harus ada");
    assert.equal(typeof recepData.stats.totalRooms, "number");
    assert.equal(typeof recepData.stats.availableRooms, "number");
    assert.equal(typeof recepData.stats.totalReservations, "number");
    assert.equal(typeof recepData.stats.inHouseGuests, "number");
    assert.ok(Array.isArray(recepData.reservationTrend), "reservationTrend harus array");
    assert.ok(Array.isArray(recepData.recentReservations), "recentReservations harus array");
  });

  record("Resepsionis TIDAK menerima data finansial (revenue) dan audit log", () => {
    assert.equal(recepData.revenue, undefined, "revenue tidak boleh ada untuk resepsionis");
    assert.equal(recepData.revenueTrend, undefined, "revenueTrend tidak boleh ada");
    assert.equal(recepData.recentActivities, undefined, "recentActivities tidak boleh ada");
  });

  // 3. Akses Admin
  const adminRes = await apiRequest<Record<string, unknown>>(
    "/api/dashboard",
    adminToken,
  );
  record("Admin dapat mengakses GET /api/dashboard (200)", () => {
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.success, true);
  });

  const adminData = adminRes.body.data as {
    stats?: Record<string, number>;
    revenue?: { total: string; today: string; range: string };
    revenueTrend?: Array<{ date: string; total: number }>;
    recentActivities?: Array<{ id: string; action: string; description: string }>;
  };

  record("Admin menerima data finansial pendapatan (revenue & revenueTrend)", () => {
    assert.ok(adminData.revenue, "revenue harus ada untuk admin");
    assert.equal(typeof adminData.revenue.total, "string");
    assert.equal(typeof adminData.revenue.today, "string");
    assert.ok(Array.isArray(adminData.revenueTrend), "revenueTrend harus array");
  });

  record("Admin menerima data audit aktivitas terbaru (recentActivities)", () => {
    assert.ok(Array.isArray(adminData.recentActivities), "recentActivities harus array");
    assert.ok(adminData.recentActivities.length > 0, "harus ada aktivitas tercatat");
  });

  // 4. Parameter days (7, 14, 30)
  const days7Res = await apiRequest<{ range: { days: number } }>(
    "/api/dashboard?days=7",
    adminToken,
  );
  record("Filter rentang waktu days=7 berjalan dengan benar (200)", () => {
    assert.equal(days7Res.status, 200);
    assert.equal(days7Res.body.data?.range?.days, 7);
  });

  const days30Res = await apiRequest<{ range: { days: number } }>(
    "/api/dashboard?days=30",
    adminToken,
  );
  record("Filter rentang waktu days=30 berjalan dengan benar (200)", () => {
    assert.equal(days30Res.status, 200);
    assert.equal(days30Res.body.data?.range?.days, 30);
  });

  const invalidDaysRes = await apiRequest(
    "/api/dashboard?days=45",
    adminToken,
  );
  record("Filter rentang waktu yang tidak valid (misal: 45) ditolak (422)", () => {
    assert.equal(invalidDaysRes.status, 422);
  });

  // 5. Activity Logs Endpoint (RBAC Admin only)
  const recepLogRes = await apiRequest("/api/activity-logs", receptionistToken);
  record("Resepsionis ditolak saat mengakses GET /api/activity-logs (403)", () => {
    assert.equal(recepLogRes.status, 403);
  });

  const adminLogRes = await apiRequest<
    Array<{ id: string; action: string; description: string; user?: unknown }>
  >("/api/activity-logs?page=1&pageSize=10", adminToken);
  record("Admin dapat mengakses GET /api/activity-logs dengan pagination (200)", () => {
    assert.equal(adminLogRes.status, 200);
    assert.equal(adminLogRes.body.success, true);
    assert.ok(Array.isArray(adminLogRes.body.data));
    assert.ok(adminLogRes.body.meta);
  });

  const filterLogRes = await apiRequest<
    Array<{ id: string; action: string }>
  >("/api/activity-logs?action=CHECK_IN", adminToken);
  record("Filter activity log berdasarkan action berhasil", () => {
    assert.equal(filterLogRes.status, 200);
    assert.ok(Array.isArray(filterLogRes.body.data));
  });

  // Ringkasan
  console.log(`\n==============================================`);
  console.log(`Hasil Pengujian: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) {
    console.error(`Detail Kegagalan:`);
    for (const f of failures) {
      console.error(` - ${f}`);
    }
    process.exit(1);
  } else {
    console.log(`SELURUH SKENARIO DASHBOARD & ACTIVITY LOGS LOLOS DENGAN SUKSES!\n`);
  }
}

main().catch((err) => {
  console.error("Kesalahan fatal saat smoke test:", err);
  process.exit(1);
});
