import assert from "node:assert/strict";

import { prisma } from "../src/lib/prisma.js";

/**
 * Smoke test manajemen pembayaran (Tahap 8A).
 * Backend harus berjalan. Script tidak mencetak password, token, DATABASE_URL, atau hash.
 *
 * Seluruh data uji dibuat dengan identitas acak sementara dan dibersihkan pada akhir pengujian.
 */

const baseUrl =
  process.env.PAYMENT_TEST_BASE_URL ??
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
    failures.push(name);
    console.error(
      `FAIL ${passed + failed}. ${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function login(email: string, password: string) {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const setCookie = response.headers.get("set-cookie");
  const body = (await response.json()) as ApiBody;

  return {
    status: response.status,
    body,
    cookie: setCookie ? setCookie.split(";")[0] ?? null : null,
  };
}

async function request<T = unknown>(
  path: string,
  init: RequestInit & { cookie?: string | null } = {},
): Promise<RequestResult<T>> {
  const { cookie, ...rest } = init;
  const headers = new Headers(rest.headers);
  headers.set("Accept", "application/json");

  if (rest.body) {
    headers.set("Content-Type", "application/json");
  }

  if (cookie) {
    headers.set("Cookie", cookie);
  }

  const response = await fetch(`${baseUrl}${path}`, { ...rest, headers });
  const body = (await response.json()) as ApiBody<T>;

  return { status: response.status, body };
}

const runId = `${Date.now().toString(36)}${Math.random()
  .toString(36)
  .slice(2, 6)}`.toUpperCase();

const testPaymentIds = new Set<string>();
const testReservationIds = new Set<string>();
const testGuestIds = new Set<string>();

const baseYear = 2030;
const dateIn = `${baseYear}-08-10`;
const dateOut = `${baseYear}-08-13`; // 3 malam

try {
  console.log(`\n=== MEMULAI SMOKE TEST PAYMENT (Run ID: ${runId}) ===\n`);

  // 1. Ambil data kamar dan user admin
  const [room, adminUser] = await Promise.all([
    prisma.room.findFirst({
      where: { status: "AVAILABLE", roomType: { isActive: true } },
      include: { roomType: true },
    }),
    prisma.user.findUnique({
      where: { email: adminEmail },
      select: { id: true },
    }),
  ]);

  if (!room || !adminUser) {
    throw new Error("Master data kamar atau admin tidak mencukupi.");
  }

  // Buat tamu uji
  const guest = await prisma.guest.create({
    data: {
      fullName: `Tamu Uji Pembayaran ${runId}`,
      phone: `0821${String(Date.now()).slice(-8)}`,
      identityNumber: `PAY-GUEST-${runId}`,
    },
  });
  testGuestIds.add(guest.id);

  // Buat reservasi uji sementara
  const numberOfNights = 3;
  const roomPrice = room.roomType.price;
  const subtotal = roomPrice.mul(numberOfNights);
  const totalAmount = subtotal;

  const testReservation = await prisma.reservation.create({
    data: {
      reservationCode: `RSV-PAY-${runId}`,
      guestId: guest.id,
      roomId: room.id,
      checkInDate: new Date(`${dateIn}T00:00:00.000Z`),
      checkOutDate: new Date(`${dateOut}T00:00:00.000Z`),
      numberOfGuests: 1,
      numberOfNights,
      roomPrice,
      subtotal,
      discount: 0,
      tax: 0,
      totalAmount,
      paidAmount: 0,
      remainingAmount: totalAmount,
      status: "PENDING",
      createdBy: adminUser.id,
    },
  });
  testReservationIds.add(testReservation.id);

  // 2. Login akun
  const adminLogin = await login(adminEmail, adminPassword);
  assert.equal(adminLogin.status, 200);
  const adminCookie = adminLogin.cookie;

  const receptionistLogin = await login(receptionistEmail, receptionistPassword);
  assert.equal(receptionistLogin.status, 200);
  const receptionistCookie = receptionistLogin.cookie;

  // -------------------------------------------------------------
  // Test 1: Autentikasi & Otorisasi Dasar
  // -------------------------------------------------------------
  const unauthList = await request("/api/payments");
  record("Akses GET /api/payments tanpa token ditolak (401)", () => {
    assert.equal(unauthList.status, 401);
  });

  const recepList = await request("/api/payments", {
    cookie: receptionistCookie,
  });
  record("Resepsionis dapat mengakses GET /api/payments (200)", () => {
    assert.equal(recepList.status, 200);
    assert.equal(recepList.body.success, true);
    assert(Array.isArray(recepList.body.data));
  });

  // -------------------------------------------------------------
  // Test 2: Validasi Nominal Pembayaran
  // -------------------------------------------------------------
  const zeroAmountRes = await request("/api/payments", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: testReservation.id,
      amount: 0,
      paymentMethod: "CASH",
      paymentType: "DEPOSIT",
    }),
  });
  record("Pembayaran dengan nominal 0 ditolak (422)", () => {
    assert.equal(zeroAmountRes.status, 422);
  });

  const negativeAmountRes = await request("/api/payments", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: testReservation.id,
      amount: -50000,
      paymentMethod: "CASH",
      paymentType: "DEPOSIT",
    }),
  });
  record("Pembayaran dengan nominal negatif ditolak (422)", () => {
    assert.equal(negativeAmountRes.status, 422);
  });

  // -------------------------------------------------------------
  // Test 3: Pembayaran Melebihi Sisa Tagihan Ditolak
  // -------------------------------------------------------------
  const excessAmount = Number(totalAmount) + 100000;
  const excessPaymentRes = await request("/api/payments", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: testReservation.id,
      amount: excessAmount,
      paymentMethod: "TRANSFER",
      paymentType: "DEPOSIT",
    }),
  });
  record(
    "Pembayaran melebihi total/sisa tagihan reservasi ditolak (400)",
    () => {
      assert.equal(excessPaymentRes.status, 400);
      assert.match(excessPaymentRes.body.message, /melebihi sisa tagihan/i);
    },
  );

  // -------------------------------------------------------------
  // Test 4: Pembayaran Deposit Valid & Sinkronisasi Trigger
  // -------------------------------------------------------------
  const depositAmount = 200000;
  const createDepositRes = await request<{
    id: string;
    paymentCode: string;
    amount: string;
    paymentStatus: string;
    paymentType: string;
  }>("/api/payments", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: testReservation.id,
      amount: depositAmount,
      paymentMethod: "QRIS",
      paymentType: "DEPOSIT",
      paymentStatus: "SUCCESS",
      notes: "Uang muka via QRIS",
    }),
  });

  let depositPaymentId = "";
  let depositPaymentCode = "";
  record("Resepsionis mencatat pembayaran deposit berhasil (201)", () => {
    assert.equal(createDepositRes.status, 201);
    assert.equal(createDepositRes.body.success, true);
    assert(createDepositRes.body.data?.id);
    depositPaymentId = createDepositRes.body.data!.id;
    depositPaymentCode = createDepositRes.body.data!.paymentCode;
    testPaymentIds.add(depositPaymentId);
    assert.equal(createDepositRes.body.data!.paymentStatus, "SUCCESS");
  });

  // Periksa sinkronisasi paid_amount dan status reservasi di database oleh trigger
  const resAfterDeposit = await prisma.reservation.findUnique({
    where: { id: testReservation.id },
  });
  record(
    "Trigger PostgreSQL payments_sync_totals otomatis memperbarui paid_amount dan remaining_amount",
    () => {
      assert(resAfterDeposit);
      assert.equal(Number(resAfterDeposit.paidAmount), depositAmount);
      assert.equal(
        Number(resAfterDeposit.remainingAmount),
        Number(totalAmount) - depositAmount,
      );
    },
  );

  record(
    "Reservasi berstatus PENDING otomatis menjadi CONFIRMED setelah pembayaran deposit sukses",
    () => {
      assert.equal(resAfterDeposit?.status, "CONFIRMED");
    },
  );

  // -------------------------------------------------------------
  // Test 5: Pembayaran Pelunasan (SETTLEMENT)
  // -------------------------------------------------------------
  const remainingExpected = Number(totalAmount) - depositAmount;
  const settlementRes = await request<{
    id: string;
    paymentCode: string;
    amount: string;
  }>("/api/payments", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: testReservation.id,
      amount: remainingExpected,
      paymentMethod: "CASH",
      paymentType: "SETTLEMENT",
      paymentStatus: "SUCCESS",
      notes: "Pelunasan tunai saat tiba",
    }),
  });

  let settlementPaymentId = "";
  record("Mencatat pembayaran pelunasan berhasil (201)", () => {
    assert.equal(settlementRes.status, 201);
    assert(settlementRes.body.data?.id);
    settlementPaymentId = settlementRes.body.data!.id;
    testPaymentIds.add(settlementPaymentId);
  });

  const resAfterSettlement = await prisma.reservation.findUnique({
    where: { id: testReservation.id },
  });
  record(
    "Setelah pelunasan, sisa tagihan reservasi menjadi 0 (Lunas)",
    () => {
      assert(resAfterSettlement);
      assert.equal(Number(resAfterSettlement.paidAmount), Number(totalAmount));
      assert.equal(Number(resAfterSettlement.remainingAmount), 0);
    },
  );

  // Coba bayar lagi setelah lunas -> harus ditolak
  const overpayRes = await request("/api/payments", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: testReservation.id,
      amount: 50000,
      paymentMethod: "CASH",
      paymentType: "SETTLEMENT",
    }),
  });
  record("Pembayaran pada reservasi yang sudah lunas ditolak (400)", () => {
    assert.equal(overpayRes.status, 400);
  });

  // -------------------------------------------------------------
  // Test 6: GET Detail Pembayaran
  // -------------------------------------------------------------
  const detailRes = await request<{
    id: string;
    paymentCode: string;
    reservation: { reservationCode: string; guest: { fullName: string } };
  }>(`/api/payments/${depositPaymentId}`, {
    cookie: receptionistCookie,
  });
  record("Mengambil detail pembayaran berhasil (200)", () => {
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data?.id, depositPaymentId);
    assert.equal(
      detailRes.body.data?.reservation.reservationCode,
      testReservation.reservationCode,
    );
    assert.equal(
      detailRes.body.data?.reservation.guest.fullName,
      guest.fullName,
    );
  });

  // -------------------------------------------------------------
  // Test 7: GET List Pembayaran dengan Search & Filter
  // -------------------------------------------------------------
  const searchCodeRes = await request<unknown[]>(
    `/api/payments?q=${encodeURIComponent(depositPaymentCode)}`,
    {
      cookie: receptionistCookie,
    },
  );
  record("Pencarian pembayaran berdasarkan paymentCode berhasil", () => {
    assert.equal(searchCodeRes.status, 200);
    assert.equal(searchCodeRes.body.data?.length, 1);
  });

  const searchResCodeRes = await request<unknown[]>(
    `/api/payments?q=${encodeURIComponent(testReservation.reservationCode)}`,
    {
      cookie: receptionistCookie,
    },
  );
  record("Pencarian pembayaran berdasarkan reservationCode berhasil", () => {
    assert.equal(searchResCodeRes.status, 200);
    assert(searchResCodeRes.body.data && searchResCodeRes.body.data.length >= 2);
  });

  const filterStatusRes = await request<unknown[]>(
    "/api/payments?paymentStatus=SUCCESS",
    {
      cookie: receptionistCookie,
    },
  );
  record("Filter pembayaran berdasarkan status SUCCESS berhasil", () => {
    assert.equal(filterStatusRes.status, 200);
    assert(filterStatusRes.body.data && filterStatusRes.body.data.length >= 2);
  });

  // -------------------------------------------------------------
  // Test 8: PATCH Status Pembayaran (Void Pembayaran SUCCESS)
  // -------------------------------------------------------------
  // Resepsionis mencoba membatalkan pembayaran SUCCESS -> harus ditolak 403 (khusus Admin)
  const recepVoidRes = await request(
    `/api/payments/${settlementPaymentId}/status`,
    {
      method: "PATCH",
      cookie: receptionistCookie,
      body: JSON.stringify({
        paymentStatus: "FAILED",
        notes: "Salah input",
      }),
    },
  );
  record(
    "Resepsionis mencoba membatalkan (void) pembayaran SUCCESS ditolak (403)",
    () => {
      assert.equal(recepVoidRes.status, 403);
    },
  );

  // Admin membatalkan pembayaran settlement ke FAILED dengan alasan (200)
  const adminVoidRes = await request<{
    id: string;
    paymentStatus: string;
  }>(`/api/payments/${settlementPaymentId}/status`, {
    method: "PATCH",
    cookie: adminCookie,
    body: JSON.stringify({
      paymentStatus: "FAILED",
      notes: "Koreksi salah input nominal kasir",
    }),
  });
  record(
    "Admin membatalkan (void) pembayaran SUCCESS menjadi FAILED berhasil (200)",
    () => {
      assert.equal(adminVoidRes.status, 200);
      assert.equal(adminVoidRes.body.data?.paymentStatus, "FAILED");
    },
  );

  // Periksa trigger PostgreSQL otomatis mengurangi paid_amount dan mengembalikan sisa tagihan
  const resAfterVoid = await prisma.reservation.findUnique({
    where: { id: testReservation.id },
  });
  record(
    "Setelah void, saldo reservasi otomatis disesuaikan kembali oleh trigger PostgreSQL",
    () => {
      assert(resAfterVoid);
      assert.equal(Number(resAfterVoid.paidAmount), depositAmount);
      assert.equal(
        Number(resAfterVoid.remainingAmount),
        Number(totalAmount) - depositAmount,
      );
    },
  );

  // -------------------------------------------------------------
  // Test 9: Proteksi Integritas DELETE Pembayaran
  // -------------------------------------------------------------
  // Admin mencoba menghapus pembayaran berstatus SUCCESS -> harus ditolak 400
  const deleteSuccessPaymentRes = await request(
    `/api/payments/${depositPaymentId}`,
    {
      method: "DELETE",
      cookie: adminCookie,
    },
  );
  record("Menghapus pembayaran berstatus SUCCESS ditolak (400)", () => {
    assert.equal(deleteSuccessPaymentRes.status, 400);
    assert.match(
      deleteSuccessPaymentRes.body.message,
      /tidak dapat dihapus untuk melindungi integritas/i,
    );
  });

  // Resepsionis mencoba menghapus pembayaran ditolak 403
  const recepDeleteRes = await request(
    `/api/payments/${settlementPaymentId}`,
    {
      method: "DELETE",
      cookie: receptionistCookie,
    },
  );
  record("Resepsionis mencoba menghapus pembayaran ditolak (403)", () => {
    assert.equal(recepDeleteRes.status, 403);
  });

  // Admin menghapus pembayaran berstatus FAILED -> diizinkan (200)
  const deleteFailedPaymentRes = await request(
    `/api/payments/${settlementPaymentId}`,
    {
      method: "DELETE",
      cookie: adminCookie,
    },
  );
  record("Admin menghapus pembayaran berstatus FAILED berhasil (200)", () => {
    assert.equal(deleteFailedPaymentRes.status, 200);
    assert.equal(deleteFailedPaymentRes.body.success, true);
    testPaymentIds.delete(settlementPaymentId);
  });

  // -------------------------------------------------------------
  // Test 10: Pembayaran pada Reservasi CANCELLED Ditolak
  // -------------------------------------------------------------
  // Batalkan reservasi sementara
  await prisma.reservation.update({
    where: { id: testReservation.id },
    data: { status: "CANCELLED" },
  });

  const payCancelledRes = await request("/api/payments", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: testReservation.id,
      amount: 100000,
      paymentMethod: "CASH",
      paymentType: "DEPOSIT",
    }),
  });
  record(
    "Pembayaran pada reservasi berstatus CANCELLED ditolak (400)",
    () => {
      assert.equal(payCancelledRes.status, 400);
    },
  );

  // -------------------------------------------------------------
  // Test 11: Audit Log Terverifikasi
  // -------------------------------------------------------------
  const paymentAuditLogs = await prisma.activityLog.findMany({
    where: {
      entity: "payment",
      entityId: { in: [depositPaymentId, settlementPaymentId] },
    },
  });
  record("ActivityLog mencatat aksi CREATE_PAYMENT dan UPDATE_PAYMENT_STATUS", () => {
    const actions = paymentAuditLogs.map((l) => l.action);
    assert(actions.includes("CREATE_PAYMENT"), "Harus ada CREATE_PAYMENT");
    assert(
      actions.includes("UPDATE_PAYMENT_STATUS"),
      "Harus ada UPDATE_PAYMENT_STATUS",
    );
  });
} finally {
  console.log("\n--- Membersihkan data pengujian pembayaran sementara ---");
  try {
    if (testPaymentIds.size > 0) {
      await prisma.activityLog.deleteMany({
        where: {
          entity: "payment",
          entityId: { in: Array.from(testPaymentIds) },
        },
      });
      await prisma.payment.deleteMany({
        where: { id: { in: Array.from(testPaymentIds) } },
      });
      console.log(`Pembersihan: ${testPaymentIds.size} pembayaran uji dihapus.`);
    }

    if (testReservationIds.size > 0) {
      await prisma.activityLog.deleteMany({
        where: {
          entity: "reservation",
          entityId: { in: Array.from(testReservationIds) },
        },
      });
      await prisma.reservation.deleteMany({
        where: { id: { in: Array.from(testReservationIds) } },
      });
      console.log(`Pembersihan: ${testReservationIds.size} reservasi uji dihapus.`);
    }

    if (testGuestIds.size > 0) {
      await prisma.guest.deleteMany({
        where: { id: { in: Array.from(testGuestIds) } },
      });
      console.log(`Pembersihan: ${testGuestIds.size} tamu uji dihapus.`);
    }
  } catch (cleanError) {
    console.error("Peringatan saat pembersihan data uji:", cleanError);
  }
}

console.log("\n==============================================");
console.log(`Hasil Pengujian: ${passed} lolos, ${failed} gagal.`);
if (failures.length > 0) {
  console.error("Daftar kegagalan:", failures);
  process.exit(1);
} else {
  console.log("SELURUH SKENARIO PAYMENT MANAGEMENT LOLOS DENGAN SUKSES!");
  process.exit(0);
}

