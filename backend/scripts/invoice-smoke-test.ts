import assert from "node:assert/strict";

import { prisma } from "../src/lib/prisma.js";

/**
 * Smoke test manajemen invoice (Tahap 8).
 * Backend harus berjalan. Script tidak mencetak password, token, DATABASE_URL, atau hash.
 *
 * Seluruh data uji dibuat dengan identitas acak sementara dan dibersihkan pada akhir pengujian.
 */

const baseUrl =
  process.env.INVOICE_TEST_BASE_URL ??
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

const testInvoiceIds = new Set<string>();
const testReservationIds = new Set<string>();
const testGuestIds = new Set<string>();

const baseYear = 2031;
const dateIn = `${baseYear}-09-10`;
const dateOut = `${baseYear}-09-12`; // 2 malam

try {
  console.log(`\n=== MEMULAI SMOKE TEST INVOICE (Run ID: ${runId}) ===\n`);

  // 1. Ambil data master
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
      fullName: `Tamu Uji Invoice ${runId}`,
      phone: `0831${String(Date.now()).slice(-8)}`,
      identityNumber: `INV-GUEST-${runId}`,
    },
  });
  testGuestIds.add(guest.id);

  // Buat reservasi uji
  const numberOfNights = 2;
  const roomPrice = room.roomType.price;
  const subtotal = roomPrice.mul(numberOfNights);
  const totalAmount = subtotal;

  const testReservation = await prisma.reservation.create({
    data: {
      reservationCode: `RSV-INV-${runId}`,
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
      status: "CONFIRMED",
      createdBy: adminUser.id,
    },
  });
  testReservationIds.add(testReservation.id);

  // Tambahkan satu biaya tambahan (additional charge)
  await prisma.additionalCharge.create({
    data: {
      reservationId: testReservation.id,
      description: "Extra Bed",
      quantity: 1,
      unitPrice: 150000,
      totalPrice: 150000,
    },
  });

  // Login akun
  const adminLogin = await login(adminEmail, adminPassword);
  assert.equal(adminLogin.status, 200);
  const adminCookie = adminLogin.cookie;

  const receptionistLogin = await login(receptionistEmail, receptionistPassword);
  assert.equal(receptionistLogin.status, 200);
  const receptionistCookie = receptionistLogin.cookie;

  // -------------------------------------------------------------
  // Test 1: Autentikasi & Otorisasi
  // -------------------------------------------------------------
  const unauthList = await request("/api/invoices");
  record("Akses GET /api/invoices tanpa token ditolak (401)", () => {
    assert.equal(unauthList.status, 401);
  });

  const recepList = await request("/api/invoices", {
    cookie: receptionistCookie,
  });
  record("Resepsionis dapat mengakses GET /api/invoices (200)", () => {
    assert.equal(recepList.status, 200);
    assert.equal(recepList.body.success, true);
    assert(Array.isArray(recepList.body.data));
  });

  // -------------------------------------------------------------
  // Test 2: Penerbitan Invoice
  // -------------------------------------------------------------
  const createInvoiceRes = await request<{
    id: string;
    invoiceNumber: string;
    subtotal: string;
    additionalCharges: string;
    totalAmount: string;
  }>("/api/invoices", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: testReservation.id,
    }),
  });

  let createdInvoiceId = "";
  let createdInvoiceNumber = "";
  record("Resepsionis berhasil menerbitkan invoice dari reservasi (201)", () => {
    assert.equal(createInvoiceRes.status, 201);
    assert.equal(createInvoiceRes.body.success, true);
    assert(createInvoiceRes.body.data?.id);
    createdInvoiceId = createInvoiceRes.body.data!.id;
    createdInvoiceNumber = createInvoiceRes.body.data!.invoiceNumber;
    testInvoiceIds.add(createdInvoiceId);

    assert(createdInvoiceNumber.startsWith("INV-"));
    assert.equal(
      Number(createInvoiceRes.body.data!.additionalCharges),
      150000,
    );
    assert.equal(
      Number(createInvoiceRes.body.data!.totalAmount),
      Number(subtotal) + 150000,
    );
  });

  // -------------------------------------------------------------
  // Test 3: Mencegah Invoice Ganda untuk Reservasi yang Sama
  // -------------------------------------------------------------
  const duplicateInvoiceRes = await request("/api/invoices", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({
      reservationId: testReservation.id,
    }),
  });
  record("Mencoba membuat invoice kedua untuk reservasi yang sama ditolak (409)", () => {
    assert.equal(duplicateInvoiceRes.status, 409);
    assert.match(duplicateInvoiceRes.body.message, /sudah memiliki invoice/i);
  });

  // -------------------------------------------------------------
  // Test 4: Mencegah Penerbitan Invoice untuk Reservasi CANCELLED
  // -------------------------------------------------------------
  const cancelledReservation = await prisma.reservation.create({
    data: {
      reservationCode: `RSV-CANC-${runId}`,
      guestId: guest.id,
      roomId: room.id,
      checkInDate: new Date(`${baseYear}-10-01T00:00:00.000Z`),
      checkOutDate: new Date(`${baseYear}-10-02T00:00:00.000Z`),
      numberOfGuests: 1,
      numberOfNights: 1,
      roomPrice,
      subtotal: roomPrice,
      totalAmount: roomPrice,
      paidAmount: 0,
      remainingAmount: roomPrice,
      status: "CANCELLED",
      createdBy: adminUser.id,
    },
  });
  testReservationIds.add(cancelledReservation.id);

  const cancelledInvoiceRes = await request("/api/invoices", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: cancelledReservation.id,
    }),
  });
  record("Menerbitkan invoice untuk reservasi CANCELLED ditolak (400)", () => {
    assert.equal(cancelledInvoiceRes.status, 400);
  });

  // -------------------------------------------------------------
  // Test 5: GET Detail Invoice
  // -------------------------------------------------------------
  const detailRes = await request<{
    id: string;
    invoiceNumber: string;
    reservation: {
      reservationCode: string;
      guest: { fullName: string };
      additionalCharges: unknown[];
    };
  }>(`/api/invoices/${createdInvoiceId}`, {
    cookie: receptionistCookie,
  });
  record("Mengambil detail invoice lengkap berhasil (200)", () => {
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.data?.id, createdInvoiceId);
    assert.equal(
      detailRes.body.data?.reservation.reservationCode,
      testReservation.reservationCode,
    );
    assert.equal(
      detailRes.body.data?.reservation.guest.fullName,
      guest.fullName,
    );
    assert.equal(detailRes.body.data?.reservation.additionalCharges.length, 1);
  });

  const notFoundDetail = await request("/api/invoices/non-existent-inv-id", {
    cookie: receptionistCookie,
  });
  record("Mengambil detail invoice yang tidak ada menghasilkan 404", () => {
    assert.equal(notFoundDetail.status, 404);
  });

  // -------------------------------------------------------------
  // Test 6: Search & Filter Invoice
  // -------------------------------------------------------------
  const searchNumberRes = await request<unknown[]>(
    `/api/invoices?q=${encodeURIComponent(createdInvoiceNumber)}`,
    {
      cookie: receptionistCookie,
    },
  );
  record("Pencarian invoice berdasarkan invoiceNumber berhasil", () => {
    assert.equal(searchNumberRes.status, 200);
    assert.equal(searchNumberRes.body.data?.length, 1);
  });

  const searchGuestRes = await request<unknown[]>(
    `/api/invoices?q=${encodeURIComponent(guest.fullName)}`,
    {
      cookie: receptionistCookie,
    },
  );
  record("Pencarian invoice berdasarkan nama tamu berhasil", () => {
    assert.equal(searchGuestRes.status, 200);
    assert(searchGuestRes.body.data && searchGuestRes.body.data.length >= 1);
  });

  // -------------------------------------------------------------
  // Test 7: Audit Log
  // -------------------------------------------------------------
  const invoiceLogs = await prisma.activityLog.findMany({
    where: {
      entity: "invoice",
      entityId: createdInvoiceId,
    },
  });
  record("ActivityLog mencatat operasi CREATE_INVOICE", () => {
    assert(invoiceLogs.length > 0);
    assert.equal(invoiceLogs[0].action, "CREATE_INVOICE");
  });
} finally {
  console.log("\n--- Membersihkan data pengujian invoice sementara ---");
  try {
    if (testInvoiceIds.size > 0) {
      await prisma.activityLog.deleteMany({
        where: {
          entity: "invoice",
          entityId: { in: Array.from(testInvoiceIds) },
        },
      });
      await prisma.invoice.deleteMany({
        where: { id: { in: Array.from(testInvoiceIds) } },
      });
      console.log(`Pembersihan: ${testInvoiceIds.size} invoice uji dihapus.`);
    }

    if (testReservationIds.size > 0) {
      await prisma.additionalCharge.deleteMany({
        where: { reservationId: { in: Array.from(testReservationIds) } },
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
    console.error("Peringatan saat membersihkan data uji:", cleanError);
  }
}

console.log("\n==============================================");
console.log(`Hasil Pengujian: ${passed} lolos, ${failed} gagal.`);
if (failures.length > 0) {
  console.error("Daftar kegagalan:", failures);
  process.exit(1);
} else {
  console.log("SELURUH SKENARIO INVOICE MANAGEMENT LOLOS DENGAN SUKSES!");
  process.exit(0);
}

