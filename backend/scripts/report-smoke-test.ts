import assert from "node:assert/strict";

import "../src/config/env.js";

/**
 * Smoke test Laporan & Ekspor Data (Tahap 11).
 * Menguji seluruh endpoint laporan (/api/reports/*), ekspor CSV, RBAC, dan filter.
 */

const baseUrl =
  process.env.REPORTS_TEST_BASE_URL ??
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
  headers: Headers;
  body: ApiBody<T>;
  rawText: string;
  hasBom: boolean;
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
    failures.push(
      `${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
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
    Accept: "application/json, text/csv, */*",
  };
  if (token) {
    headers.Cookie = `pohoninn_session=${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: "GET",
    headers,
  });

  const arrayBuffer = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const hasBom =
    buffer.length >= 3 &&
    buffer[0] === 0xef &&
    buffer[1] === 0xbb &&
    buffer[2] === 0xbf;
  const rawText = buffer.toString("utf-8");

  let body: ApiBody<T> = { success: false, message: "" };
  try {
    body = JSON.parse(rawText);
  } catch {
    // Non-JSON response (e.g. CSV)
  }

  return { status: res.status, headers: res.headers, body, rawText, hasBom };
}

async function main() {
  console.log(`\n=== MEMULAI SMOKE TEST LAPORAN & EKSPOR DATA (TAHAP 11) ===\n`);

  const [adminToken, receptionistToken] = await Promise.all([
    login(adminEmail, adminPassword),
    login(receptionistEmail, receptionistPassword),
  ]);

  // 1. Akses tanpa token ditolak (401)
  const unauthRes = await apiRequest("/api/reports/dashboard");
  record("Akses GET /api/reports/dashboard tanpa token ditolak (401)", () => {
    assert.equal(unauthRes.status, 401);
  });

  // 2. Akses dengan token tidak valid ditolak (401)
  const invalidRes = await apiRequest(
    "/api/reports/dashboard",
    "token_tidak_valid",
  );
  record("Akses GET /api/reports/dashboard dengan token palsu ditolak (401)", () => {
    assert.equal(invalidRes.status, 401);
  });

  // 3. Resepsionis dapat mengakses Dashboard Report (200), metrik pendapatan disembunyikan
  const recepDashboard = await apiRequest<Record<string, unknown>>(
    "/api/reports/dashboard",
    receptionistToken,
  );
  record("Resepsionis dapat mengakses GET /api/reports/dashboard (200)", () => {
    assert.equal(recepDashboard.status, 200);
    assert.equal(recepDashboard.body.success, true);
    assert.ok(recepDashboard.body.data);
    assert.equal(typeof recepDashboard.body.data.occupancyRate, "number");
    assert.equal(typeof recepDashboard.body.data.totalReservations, "number");
    // Metrik keuangan tidak disertakan untuk Resepsionis
    assert.equal(recepDashboard.body.data.totalRevenue, undefined);
    assert.equal(recepDashboard.body.data.recentTransactions, undefined);
  });

  // 4. Admin dapat mengakses Dashboard Report lengkap dengan keuangan
  const adminDashboard = await apiRequest<Record<string, unknown>>(
    "/api/reports/dashboard",
    adminToken,
  );
  record("Admin mengakses GET /api/reports/dashboard lengkap dengan totalRevenue (200)", () => {
    assert.equal(adminDashboard.status, 200);
    assert.equal(adminDashboard.body.success, true);
    assert.ok(adminDashboard.body.data);
    assert.equal(typeof adminDashboard.body.data.totalRevenue, "number");
    assert.equal(typeof adminDashboard.body.data.totalPayments, "number");
    assert.ok(Array.isArray(adminDashboard.body.data.roomTypeStats));
    assert.ok(Array.isArray(adminDashboard.body.data.dailyReservations));
    assert.ok(Array.isArray(adminDashboard.body.data.dailyRevenue));
  });

  // 5. Filter tanggal pada Dashboard Report berfungsi
  const filteredDashboard = await apiRequest<Record<string, unknown>>(
    "/api/reports/dashboard?startDate=2026-11-01&endDate=2026-11-15",
    adminToken,
  );
  record("Filter tanggal startDate dan endDate pada dashboard report berjalan (200)", () => {
    assert.equal(filteredDashboard.status, 200);
    const data = filteredDashboard.body.data as {
      period: { startDate: string; endDate: string; totalDays: number };
    };
    assert.equal(data.period.startDate, "2026-11-01");
    assert.equal(data.period.endDate, "2026-11-15");
    assert.equal(data.period.totalDays, 15);
  });

  // 6. Tanggal terbalik (startDate > endDate) ditolak (422)
  const invertedDateRes = await apiRequest(
    "/api/reports/dashboard?startDate=2026-11-20&endDate=2026-11-10",
    adminToken,
  );
  record("startDate > endDate pada parameter query ditolak (422)", () => {
    assert.equal(invertedDateRes.status, 422);
  });

  // 7. Format tanggal tidak valid ditolak (422)
  const invalidDateRes = await apiRequest(
    "/api/reports/dashboard?startDate=bukan-tanggal",
    adminToken,
  );
  record("Format tanggal tidak valid pada parameter query ditolak (422)", () => {
    assert.equal(invalidDateRes.status, 422);
  });

  // 8. Resepsionis mencoba akses Laporan Pendapatan ditolak (403)
  const recepRevenueRes = await apiRequest(
    "/api/reports/revenue",
    receptionistToken,
  );
  record("Resepsionis dilarang mengakses GET /api/reports/revenue (403)", () => {
    assert.equal(recepRevenueRes.status, 403);
  });

  // 9. Resepsionis mencoba ekspor Laporan Pendapatan ke CSV ditolak (403)
  const recepRevenueExportRes = await apiRequest(
    "/api/reports/revenue/export",
    receptionistToken,
  );
  record("Resepsionis dilarang ekspor GET /api/reports/revenue/export ke CSV (403)", () => {
    assert.equal(recepRevenueExportRes.status, 403);
  });

  // 10. Admin mengakses Laporan Pendapatan (200)
  const adminRevenueRes = await apiRequest<Record<string, unknown>>(
    "/api/reports/revenue",
    adminToken,
  );
  record("Admin dapat mengakses GET /api/reports/revenue (200)", () => {
    assert.equal(adminRevenueRes.status, 200);
    assert.equal(adminRevenueRes.body.success, true);
    assert.ok(adminRevenueRes.body.data);
    const data = adminRevenueRes.body.data as {
      summary: { totalRevenue: number; totalTransactions: number };
      byPaymentMethod: { CASH: number; TRANSFER: number; QRIS: number };
      dailyTrend: unknown[];
      transactions: unknown[];
    };
    assert.equal(typeof data.summary.totalRevenue, "number");
    assert.equal(typeof data.summary.totalTransactions, "number");
    assert.ok(Array.isArray(data.dailyTrend));
    assert.ok(Array.isArray(data.transactions));
  });

  // 11. Admin mengekspor Laporan Pendapatan ke CSV (200)
  const revenueCsvRes = await apiRequest(
    "/api/reports/revenue/export",
    adminToken,
  );
  record("Admin berhasil mengekspor Laporan Pendapatan ke file CSV (200)", () => {
    assert.equal(revenueCsvRes.status, 200);
    assert.ok(
      revenueCsvRes.headers.get("content-type")?.includes("text/csv"),
      "Content-Type harus text/csv",
    );
    assert.ok(
      revenueCsvRes.headers
        .get("content-disposition")
        ?.includes("attachment; filename="),
      "Content-Disposition harus attachment",
    );
    // Verifikasi UTF-8 BOM (\uFEFF) untuk kompabilitas Microsoft Excel
    assert.ok(
      revenueCsvRes.hasBom,
      "File CSV harus diawali UTF-8 BOM",
    );
    assert.ok(
      revenueCsvRes.rawText.includes("Kode Pembayaran"),
      "CSV harus memiliki header kolom",
    );
  });

  // 12. Resepsionis & Admin dapat mengakses Laporan Reservasi (200)
  const recepResReport = await apiRequest<Record<string, unknown>>(
    "/api/reports/reservations",
    receptionistToken,
  );
  record("Resepsionis dapat mengakses GET /api/reports/reservations (200)", () => {
    assert.equal(recepResReport.status, 200);
    assert.equal(recepResReport.body.success, true);
    const data = recepResReport.body.data as {
      summary: { totalReservations: number; totalNights: number };
      byStatus: Record<string, number>;
      reservations: unknown[];
    };
    assert.equal(typeof data.summary.totalReservations, "number");
    assert.ok(data.byStatus);
    assert.ok(Array.isArray(data.reservations));
  });

  // 13. Resepsionis dapat mengekspor Laporan Reservasi ke CSV (200)
  const recepResExport = await apiRequest(
    "/api/reports/reservations/export",
    receptionistToken,
  );
  record("Resepsionis berhasil mengekspor Laporan Reservasi ke CSV (200)", () => {
    assert.equal(recepResExport.status, 200);
    assert.ok(recepResExport.hasBom);
    assert.ok(recepResExport.rawText.includes("Kode Reservasi"));
    assert.ok(recepResExport.rawText.includes("Nama Tamu"));
  });

  // 14. Filter status pada Laporan Reservasi berjalan
  const filteredResReport = await apiRequest<Record<string, unknown>>(
    "/api/reports/reservations?status=CONFIRMED",
    adminToken,
  );
  record("Filter status pada laporan reservasi berjalan (200)", () => {
    assert.equal(filteredResReport.status, 200);
    const data = filteredResReport.body.data as {
      reservations: Array<{ status: string }>;
    };
    const allMatch = data.reservations.every((r) => r.status === "CONFIRMED");
    assert.equal(allMatch, true);
  });

  // 15. Akses Laporan Okupansi (200)
  const occupancyRes = await apiRequest<Record<string, unknown>>(
    "/api/reports/occupancy",
    receptionistToken,
  );
  record("Resepsionis dan Admin dapat mengakses GET /api/reports/occupancy (200)", () => {
    assert.equal(occupancyRes.status, 200);
    assert.equal(occupancyRes.body.success, true);
    const data = occupancyRes.body.data as {
      totalRooms: number;
      averageOccupancyRate: number;
      byRoomType: unknown[];
      dailyOccupancy: unknown[];
    };
    assert.equal(typeof data.totalRooms, "number");
    assert.equal(typeof data.averageOccupancyRate, "number");
    assert.ok(Array.isArray(data.byRoomType));
    assert.ok(Array.isArray(data.dailyOccupancy));
  });

  // 16. Ekspor Laporan Okupansi ke CSV (200)
  const occupancyExport = await apiRequest(
    "/api/reports/occupancy/export",
    adminToken,
  );
  record("Admin berhasil mengekspor Laporan Okupansi ke CSV (200)", () => {
    assert.equal(occupancyExport.status, 200);
    assert.ok(occupancyExport.hasBom);
    assert.ok(occupancyExport.rawText.includes("Tingkat Okupansi (%)"));
  });

  // 17. Resepsionis dilarang mengakses Laporan Pembayaran Finansial (403)
  const recepPaymentRes = await apiRequest(
    "/api/reports/payments",
    receptionistToken,
  );
  record("Resepsionis dilarang mengakses GET /api/reports/payments (403)", () => {
    assert.equal(recepPaymentRes.status, 403);
  });

  // 18. Admin dapat mengakses Laporan Pembayaran (200)
  const adminPaymentRes = await apiRequest<Record<string, unknown>>(
    "/api/reports/payments",
    adminToken,
  );
  record("Admin dapat mengakses GET /api/reports/payments (200)", () => {
    assert.equal(adminPaymentRes.status, 200);
    assert.equal(adminPaymentRes.body.success, true);
    const data = adminPaymentRes.body.data as {
      summary: { totalSuccessAmount: number };
      payments: unknown[];
    };
    assert.equal(typeof data.summary.totalSuccessAmount, "number");
    assert.ok(Array.isArray(data.payments));
  });

  // 19. Admin mengekspor Laporan Pembayaran ke CSV (200)
  const paymentExport = await apiRequest(
    "/api/reports/payments/export",
    adminToken,
  );
  record("Admin berhasil mengekspor Laporan Pembayaran ke CSV (200)", () => {
    assert.equal(paymentExport.status, 200);
    assert.ok(paymentExport.hasBom);
    assert.ok(paymentExport.rawText.includes("Nominal (IDR)"));
  });

  // 20. Akses Laporan Kamar (200)
  const roomsReportRes = await apiRequest<Record<string, unknown>>(
    "/api/reports/rooms",
    adminToken,
  );
  record("Admin dapat mengakses GET /api/reports/rooms dengan totalRevenue (200)", () => {
    assert.equal(roomsReportRes.status, 200);
    assert.equal(roomsReportRes.body.success, true);
    const data = roomsReportRes.body.data as {
      totalRooms: number;
      rooms: Array<{ totalRevenue?: number; roomNumber: string }>;
    };
    assert.ok(data.totalRooms > 0);
    assert.ok(data.rooms.length > 0);
    assert.ok(data.rooms[0].totalRevenue !== undefined);
  });

  // 21. Resepsionis mengakses Laporan Kamar (200), totalRevenue di-mask
  const recepRoomsReport = await apiRequest<Record<string, unknown>>(
    "/api/reports/rooms",
    receptionistToken,
  );
  record("Resepsionis mengakses GET /api/reports/rooms tanpa totalRevenue (200)", () => {
    assert.equal(recepRoomsReport.status, 200);
    const data = recepRoomsReport.body.data as {
      rooms: Array<{ totalRevenue?: number }>;
    };
    assert.equal(data.rooms[0].totalRevenue, undefined);
  });

  // 22. Ekspor Laporan Kamar ke CSV (200)
  const roomsExport = await apiRequest("/api/reports/rooms/export", adminToken);
  record("Admin berhasil mengekspor Laporan Kamar ke CSV (200)", () => {
    assert.equal(roomsExport.status, 200);
    assert.ok(roomsExport.hasBom);
    assert.ok(roomsExport.rawText.includes("Nomor Kamar"));
    assert.ok(roomsExport.rawText.includes("Total Pendapatan (IDR)"));
  });

  // 23. Filter tipe kamar pada Laporan Okupansi & Kamar
  const roomTypesRes = await apiRequest<Array<{ id: string }>>(
    "/api/room-types",
    adminToken,
  );
  const firstRoomTypeId =
    Array.isArray(roomTypesRes.body.data) && roomTypesRes.body.data.length > 0
      ? (roomTypesRes.body.data[0] as { id: string }).id
      : undefined;

  if (firstRoomTypeId) {
    const typeOccupancy = await apiRequest<Record<string, unknown>>(
      `/api/reports/occupancy?roomTypeId=${firstRoomTypeId}`,
      adminToken,
    );
    record("Filter roomTypeId pada laporan okupansi berjalan (200)", () => {
      assert.equal(typeOccupancy.status, 200);
      const data = typeOccupancy.body.data as {
        byRoomType: Array<{ roomTypeId: string }>;
      };
      assert.equal(data.byRoomType.length, 1);
      assert.equal(data.byRoomType[0].roomTypeId, firstRoomTypeId);
    });
  }

  // 24. Penanganan data kosong (rentang tanggal masa depan) aman dan tidak crash
  const futureReport = await apiRequest<Record<string, unknown>>(
    "/api/reports/dashboard?startDate=2099-01-01&endDate=2099-01-07",
    adminToken,
  );
  record("Penanganan rentang tanggal masa depan (data kosong) aman dan mengembalikan 200", () => {
    assert.equal(futureReport.status, 200);
    const data = futureReport.body.data as {
      totalReservations: number;
      totalRevenue: number;
      occupancyRate: number;
    };
    assert.equal(data.totalReservations, 0);
    assert.equal(data.totalRevenue, 0);
    assert.equal(data.occupancyRate, 0);
  });

  console.log(`\n==============================================`);
  console.log(`Hasil Pengujian Laporan: ${passed} lolos, ${failed} gagal.`);
  if (failed > 0) {
    console.error(`Kegagalan:\n${failures.join("\n")}`);
    process.exit(1);
  } else {
    console.log(`SELURUH SKENARIO LAPORAN & EKSPOR DATA LOLOS DENGAN SUKSES!`);
  }
}

main().catch((err) => {
  console.error("Unhandled error in report-smoke-test:", err);
  process.exit(1);
});
