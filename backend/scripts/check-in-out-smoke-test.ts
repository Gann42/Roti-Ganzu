import assert from "node:assert/strict";

import { Prisma } from "../src/generated/prisma/client.js";
import { prisma } from "../src/lib/prisma.js";

/**
 * Smoke test operasional check-in & check-out (Tahap 9A).
 * Backend harus berjalan. Script tidak mencetak password, token, DATABASE_URL, atau hash.
 *
 * Seluruh data uji (kamar, tamu, reservasi, pembayaran, invoice, charge, log)
 * dibuat dengan penanda runId dan dibersihkan pada akhir pengujian.
 */

const baseUrl =
  process.env.CHECK_IN_OUT_TEST_BASE_URL ??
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

interface ApiErrorDetails {
  code?: string;
  billing?: {
    totalAmount?: string | number;
    paidAmount?: string | number;
    remainingAmount?: string | number;
    additionalChargesTotal?: string | number;
  };
}

interface ApiBody<T = unknown> {
  success: boolean;
  message: string;
  data?: T;
  meta?: Record<string, unknown>;
  errors?: ApiErrorDetails;
}

interface RequestResult<T = unknown> {
  status: number;
  body: ApiBody<T>;
}

interface ReservationPayload {
  id: string;
  reservationCode: string;
  status: string;
  checkInAt: string | null;
  checkInBy: string | null;
  checkOutAt: string | null;
  checkOutBy: string | null;
  notes: string | null;
  totalAmount: string;
  additionalChargesTotal: string;
  paidAmount: string;
  remainingAmount: string;
  room: { id: string; roomNumber: string; status: string };
  checkInByUser?: { id: string; name: string; role: string } | null;
  checkOutByUser?: { id: string; name: string; role: string } | null;
  billingSummary?: {
    totalAmount: string;
    paidAmount: string;
    remainingAmount: string;
    additionalChargesTotal: string;
    isSettled: boolean;
    canCheckOut: boolean;
    overridden: boolean;
  };
}

interface SummaryPayload {
  reservation: ReservationPayload;
  summary: {
    totalAmount: string;
    paidAmount: string;
    remainingAmount: string;
    additionalChargesTotal: string;
    unbilledAdditionalChargesTotal: string;
    isSettled: boolean;
    canCheckOut: boolean;
    requiresAdminOverride: boolean;
  };
}

interface CheckInDetailPayload extends SummaryPayload {
  eligibility: {
    canCheckIn: boolean;
    blockers: Array<{ code: string; message: string }>;
    isEarlyCheckIn: boolean;
    hotelDate: string;
  };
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

function hotelDate(offsetDays = 0): string {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() + offsetDays);

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${value("year")}-${value("month")}-${value("day")}`;
}

function dateAt(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

const runId = `${Date.now().toString(36)}${Math.random()
  .toString(36)
  .slice(2, 6)}`.toUpperCase();
const marker = runId.slice(-8);

const testGuestIds = new Set<string>();
const testRoomIds = new Set<string>();
const testReservationIds = new Set<string>();
const testPaymentIds = new Set<string>();
const testInvoiceIds = new Set<string>();
const testReservationCodes = new Set<string>();

const today = hotelDate(0);
const tomorrow = hotelDate(1);
const dayAfterTomorrow = hotelDate(2);
const yesterday = hotelDate(-1);
const futureIn = hotelDate(10);
const futureOut = hotelDate(12);

try {
  console.log(`\n=== MEMULAI SMOKE TEST CHECK-IN / CHECK-OUT (Run ID: ${runId}) ===\n`);

  const [roomType, adminUser, receptionistUser] = await Promise.all([
    prisma.roomType.findFirst({
      where: { isActive: true },
      orderBy: { price: "asc" },
    }),
    prisma.user.findUnique({
      where: { email: adminEmail },
      select: { id: true, name: true, role: true },
    }),
    prisma.user.findUnique({
      where: { email: receptionistEmail },
      select: { id: true, name: true, role: true },
    }),
  ]);

  if (!roomType || !adminUser || !receptionistUser) {
    throw new Error("Master data tipe kamar, admin, atau resepsionis tidak lengkap.");
  }

  const guest = await prisma.guest.create({
    data: {
      fullName: `Tamu Uji CheckInOut ${runId}`,
      phone: `0822${String(Date.now()).slice(-8)}`,
      identityNumber: `CIO-GUEST-${runId}`,
    },
  });
  testGuestIds.add(guest.id);

  async function createTestRoom(label: string, status: "AVAILABLE" | "OCCUPIED" | "CLEANING") {
    const room = await prisma.room.create({
      data: {
        roomNumber: `T9-${marker}-${label}`.slice(0, 20),
        floor: 9,
        roomTypeId: roomType.id,
        status,
        description: `Kamar uji sementara check-in/out ${runId}`,
      },
    });
    testRoomIds.add(room.id);
    return room;
  }

  async function createReservation(options: {
    codeSuffix: string;
    roomId: string;
    checkInDate: string;
    checkOutDate: string;
    status: "PENDING" | "CONFIRMED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";
    paidAmount?: Prisma.Decimal;
    checkInAt?: Date;
  }) {
    const stayIn = dateAt(options.checkInDate);
    const stayOut = dateAt(options.checkOutDate);
    const nights = Math.round(
      (stayOut.getTime() - stayIn.getTime()) / (24 * 60 * 60 * 1_000),
    );
    const subtotal = roomType.price.mul(nights);
    const paidAmount = options.paidAmount ?? new Prisma.Decimal(0);
    const remainingAmount = subtotal.sub(paidAmount);
    const code = `RSV-CIO-${options.codeSuffix}-${runId}`;

    const reservation = await prisma.reservation.create({
      data: {
        reservationCode: code,
        guestId: guest.id,
        roomId: options.roomId,
        checkInDate: stayIn,
        checkOutDate: stayOut,
        numberOfGuests: 1,
        numberOfNights: nights,
        roomPrice: roomType.price,
        subtotal,
        discount: 0,
        tax: 0,
        totalAmount: subtotal,
        additionalChargesTotal: 0,
        paidAmount,
        remainingAmount,
        status: options.status,
        checkInAt: options.checkInAt,
        checkInBy: options.checkInAt ? adminUser.id : null,
        createdBy: adminUser.id,
        notes: `Data uji sementara ${runId}`,
      },
    });

    testReservationIds.add(reservation.id);
    testReservationCodes.add(reservation.reservationCode);
    return reservation;
  }

  const [roomCheckIn, roomPending, roomEarly, roomBilling, roomOverride, roomPast, roomStatusFlow] =
    await Promise.all([
      createTestRoom("A", "AVAILABLE"),
      createTestRoom("B", "AVAILABLE"),
      createTestRoom("C", "AVAILABLE"),
      createTestRoom("D", "OCCUPIED"),
      createTestRoom("E", "OCCUPIED"),
      createTestRoom("F", "AVAILABLE"),
      createTestRoom("H", "AVAILABLE"),
    ]);

  const resCheckIn = await createReservation({
    codeSuffix: "IN",
    roomId: roomCheckIn.id,
    checkInDate: today,
    checkOutDate: tomorrow,
    status: "CONFIRMED",
  });

  const resPending = await createReservation({
    codeSuffix: "PEND",
    roomId: roomPending.id,
    checkInDate: today,
    checkOutDate: tomorrow,
    status: "PENDING",
  });

  const resEarly = await createReservation({
    codeSuffix: "EARLY",
    roomId: roomEarly.id,
    checkInDate: tomorrow,
    checkOutDate: dayAfterTomorrow,
    status: "CONFIRMED",
  });

  const now = new Date();
  const resBilling = await createReservation({
    codeSuffix: "BILL",
    roomId: roomBilling.id,
    checkInDate: today,
    checkOutDate: tomorrow,
    status: "CHECKED_IN",
    checkInAt: now,
  });

  const resOverride = await createReservation({
    codeSuffix: "OVR",
    roomId: roomOverride.id,
    checkInDate: today,
    checkOutDate: tomorrow,
    status: "CHECKED_IN",
    checkInAt: now,
  });

  const resPast = await createReservation({
    codeSuffix: "PAST",
    roomId: roomPast.id,
    checkInDate: yesterday,
    checkOutDate: today,
    status: "CONFIRMED",
  });

  const resBusy = await createReservation({
    codeSuffix: "BUSY",
    roomId: roomCheckIn.id,
    checkInDate: futureIn,
    checkOutDate: futureOut,
    status: "CONFIRMED",
  });

  const resStatusFlow = await createReservation({
    codeSuffix: "PATCH",
    roomId: roomStatusFlow.id,
    checkInDate: today,
    checkOutDate: tomorrow,
    status: "CONFIRMED",
  });

  const adminLogin = await login(adminEmail, adminPassword);
  assert.equal(adminLogin.status, 200, "Login admin harus sukses");
  const adminCookie = adminLogin.cookie;

  const receptionistLogin = await login(receptionistEmail, receptionistPassword);
  assert.equal(receptionistLogin.status, 200, "Login resepsionis harus sukses");
  const receptionistCookie = receptionistLogin.cookie;

  // -----------------------------------------------------------------
  // 1. Autentikasi & daftar antrean
  // -----------------------------------------------------------------
  const unauthCheckIn = await request("/api/check-in");
  record("Akses antrean check-in tanpa autentikasi ditolak (401)", () => {
    assert.equal(unauthCheckIn.status, 401);
  });

  const adminCheckInQueue = await request<ReservationPayload[]>(
    `/api/check-in?date=${today}&pageSize=100`,
    { cookie: adminCookie },
  );
  record("Admin dapat melihat antrean check-in dan reservasi CONFIRMED muncul", () => {
    assert.equal(adminCheckInQueue.status, 200);
    assert.equal(adminCheckInQueue.body.success, true);
    assert(Array.isArray(adminCheckInQueue.body.data));
    const found = adminCheckInQueue.body.data.some(
      (item) => item.id === resCheckIn.id && item.status === "CONFIRMED",
    );
    assert.equal(found, true, "reservasi CONFIRMED harus ada di antrean check-in");
  });

  const receptionistCheckOutQueue = await request<ReservationPayload[]>(
    "/api/check-out?pageSize=100",
    { cookie: receptionistCookie },
  );
  record("Resepsionis dapat melihat antrean check-out tamu in-house", () => {
    assert.equal(receptionistCheckOutQueue.status, 200);
    const found = receptionistCheckOutQueue.body.data?.some(
      (item) => item.id === resBilling.id && item.status === "CHECKED_IN",
    );
    assert.equal(found, true, "reservasi CHECKED_IN harus ada di antrean check-out");
  });

  const searchQueue = await request<ReservationPayload[]>(
    `/api/check-in?q=${encodeURIComponent(resCheckIn.reservationCode)}`,
    { cookie: receptionistCookie },
  );
  record("Pencarian antrean check-in berdasarkan kode reservasi berhasil", () => {
    assert.equal(searchQueue.status, 200);
    assert.equal(searchQueue.body.data?.some((item) => item.id === resCheckIn.id), true);
  });

  // -----------------------------------------------------------------
  // 2. Detail reservasi sebelum check-in
  // -----------------------------------------------------------------
  const detailBeforeCheckIn = await request<CheckInDetailPayload>(
    `/api/check-in/${resCheckIn.id}`,
    { cookie: receptionistCookie },
  );
  record("Detail reservasi sebelum check-in menampilkan kelayakan dan tagihan", () => {
    assert.equal(detailBeforeCheckIn.status, 200);
    assert.equal(detailBeforeCheckIn.body.data?.reservation.id, resCheckIn.id);
    assert.equal(detailBeforeCheckIn.body.data?.eligibility.canCheckIn, true);
    assert.equal(detailBeforeCheckIn.body.data?.eligibility.blockers.length, 0);
    assert.equal(Number(detailBeforeCheckIn.body.data?.summary.remainingAmount), Number(roomType.price));
  });

  const detailNotFound = await request("/api/check-in/non-existent-id", {
    cookie: receptionistCookie,
  });
  record("Detail reservasi check-in yang tidak ada menghasilkan 404", () => {
    assert.equal(detailNotFound.status, 404);
  });

  // -----------------------------------------------------------------
  // 3. Check-in ditolak untuk reservasi yang belum dikonfirmasi
  // -----------------------------------------------------------------
  const pendingCheckIn = await request(
    `/api/check-in/${resPending.id}`,
    {
      method: "POST",
      cookie: receptionistCookie,
      body: JSON.stringify({}),
    },
  );
  record("Check-in reservasi PENDING ditolak (400)", () => {
    assert.equal(pendingCheckIn.status, 400);
    assert.match(pendingCheckIn.body.message, /belum dikonfirmasi/i);
    assert.equal(pendingCheckIn.body.errors?.code, "NOT_CONFIRMED");
  });

  // -----------------------------------------------------------------
  // 4. Check-in berhasil oleh Resepsionis
  // -----------------------------------------------------------------
  const checkInResult = await request<ReservationPayload>(
    `/api/check-in/${resCheckIn.id}`,
    {
      method: "POST",
      cookie: receptionistCookie,
      body: JSON.stringify({ notes: `Check-in uji ${runId}` }),
    },
  );

  record("Resepsionis berhasil memproses check-in (200)", () => {
    assert.equal(checkInResult.status, 200);
    assert.equal(checkInResult.body.data?.status, "CHECKED_IN");
    assert.ok(checkInResult.body.data?.checkInAt);
    assert.equal(checkInResult.body.data?.checkInBy, receptionistUser.id);
    assert.equal(checkInResult.body.data?.checkInByUser?.name, receptionistUser.name);
    assert.equal(checkInResult.body.data?.room.status, "OCCUPIED");
    assert.match(checkInResult.body.data?.notes ?? "", /\[Check-In:/);
  });

  const roomAfterCheckIn = await prisma.room.findUnique({
    where: { id: roomCheckIn.id },
  });
  record("Check-in memperbarui status kamar menjadi OCCUPIED", () => {
    assert.equal(roomAfterCheckIn?.status, "OCCUPIED");
  });

  const doubleCheckIn = await request(
    `/api/check-in/${resCheckIn.id}`,
    {
      method: "POST",
      cookie: adminCookie,
      body: JSON.stringify({}),
    },
  );
  record("Check-in ganda pada reservasi yang sama ditolak (409)", () => {
    assert.equal(doubleCheckIn.status, 409);
    assert.equal(doubleCheckIn.body.errors?.code, "ALREADY_CHECKED_IN");
  });

  const busyCheckIn = await request(
    `/api/check-in/${resBusy.id}`,
    {
      method: "POST",
      cookie: adminCookie,
      body: JSON.stringify({}),
    },
  );
  record("Check-in ditolak jika kamar masih OCCUPIED (409)", () => {
    assert.equal(busyCheckIn.status, 409);
    assert.equal(busyCheckIn.body.errors?.code, "ROOM_OCCUPIED");
  });

  const pastCheckIn = await request(
    `/api/check-in/${resPast.id}`,
    {
      method: "POST",
      cookie: adminCookie,
      body: JSON.stringify({}),
    },
  );
  record("Check-in reservasi yang sudah melewati tanggal check-out ditolak (400)", () => {
    assert.equal(pastCheckIn.status, 400);
    assert.equal(pastCheckIn.body.errors?.code, "STAY_ENDED");
  });

  // -----------------------------------------------------------------
  // 5. Early check-in membutuhkan override Admin
  // -----------------------------------------------------------------
  const earlyByReceptionist = await request(
    `/api/check-in/${resEarly.id}`,
    {
      method: "POST",
      cookie: receptionistCookie,
      body: JSON.stringify({ overrideEarlyCheckIn: true }),
    },
  );
  record("Early check-in oleh Resepsionis ditolak (403)", () => {
    assert.equal(earlyByReceptionist.status, 403);
    assert.match(earlyByReceptionist.body.message, /hanya admin/i);
  });

  const earlyWithoutOverride = await request(
    `/api/check-in/${resEarly.id}`,
    {
      method: "POST",
      cookie: adminCookie,
      body: JSON.stringify({}),
    },
  );
  record("Early check-in tanpa persetujuan ditolak (400)", () => {
    assert.equal(earlyWithoutOverride.status, 400);
    assert.equal(
      earlyWithoutOverride.body.errors?.code,
      "EARLY_CHECK_IN_REQUIRES_APPROVAL",
    );
  });

  const earlyWithOverride = await request<ReservationPayload>("/api/check-in", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({
      reservationId: resEarly.id,
      overrideEarlyCheckIn: true,
      notes: `Early check-in uji ${runId}`,
    }),
  });
  record("Admin dapat menyetujui early check-in melalui body reservationId", () => {
    assert.equal(earlyWithOverride.status, 200);
    assert.equal(earlyWithOverride.body.data?.status, "CHECKED_IN");
    assert.equal(earlyWithOverride.body.data?.checkInBy, adminUser.id);
  });

  // -----------------------------------------------------------------
  // 6. Check-out ditolak sebelum check-in
  // -----------------------------------------------------------------
  const checkoutBeforeCheckIn = await request(
    `/api/check-out/${resPending.id}`,
    {
      method: "POST",
      cookie: receptionistCookie,
      body: JSON.stringify({}),
    },
  );
  record("Check-out reservasi yang belum check-in ditolak (400)", () => {
    assert.equal(checkoutBeforeCheckIn.status, 400);
    assert.equal(checkoutBeforeCheckIn.body.errors?.code, "NOT_CHECKED_IN");
  });

  // -----------------------------------------------------------------
  // 7. Validasi tagihan dan biaya tambahan
  // -----------------------------------------------------------------
  const invoiceResponse = await request<{ id: string; totalAmount: string }>(
    "/api/invoices",
    {
      method: "POST",
      cookie: receptionistCookie,
      body: JSON.stringify({ reservationId: resBilling.id }),
    },
  );
  record("Invoice awal reservasi uji berhasil diterbitkan", () => {
    assert.equal(invoiceResponse.status, 201);
    assert.ok(invoiceResponse.body.data?.id);
    testInvoiceIds.add(invoiceResponse.body.data!.id);
    assert.equal(Number(invoiceResponse.body.data!.totalAmount), Number(roomType.price));
  });

  const payRoom = await request<{ id: string }>("/api/payments", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: resBilling.id,
      amount: Number(roomType.price),
      paymentMethod: "CASH",
      paymentType: "SETTLEMENT",
      paymentStatus: "SUCCESS",
      notes: `Pelunasan kamar uji ${runId}`,
    }),
  });
  record("Pembayaran biaya kamar dapat dicatat sebelum biaya tambahan", () => {
    assert.equal(payRoom.status, 201);
    assert.ok(payRoom.body.data?.id);
    testPaymentIds.add(payRoom.body.data!.id);
  });

  const summaryBeforeCharge = await request<SummaryPayload>(
    `/api/check-out/${resBilling.id}/summary`,
    { cookie: adminCookie },
  );
  record("Ringkasan check-out menunjukkan tagihan lunas sebelum biaya tambahan", () => {
    assert.equal(summaryBeforeCharge.status, 200);
    assert.equal(Number(summaryBeforeCharge.body.data?.summary.remainingAmount), 0);
    assert.equal(summaryBeforeCharge.body.data?.summary.canCheckOut, true);
  });

  const addCharge = await request<SummaryPayload>(
    `/api/check-out/${resBilling.id}/charges`,
    {
      method: "POST",
      cookie: receptionistCookie,
      body: JSON.stringify({
        additionalCharges: [
          { description: "Laundry Express", quantity: 1, unitPrice: 75_000 },
          { description: "Minibar", quantity: 3, unitPrice: 25_000 },
        ],
        notes: `Biaya tambahan uji ${runId}`,
      }),
    },
  );
  record("Biaya tambahan dapat ditambahkan dan masuk ke total tagihan", () => {
    assert.equal(addCharge.status, 200);
    assert.equal(Number(addCharge.body.data?.summary.additionalChargesTotal), 150_000);
    assert.equal(
      Number(addCharge.body.data?.summary.totalAmount),
      Number(roomType.price) + 150_000,
    );
    assert.equal(Number(addCharge.body.data?.summary.remainingAmount), 150_000);
    assert.equal(addCharge.body.data?.summary.isSettled, false);
  });

  const invoiceAfterCharge = await request<{ totalAmount: string; additionalCharges: string }>(
    `/api/invoices/${Array.from(testInvoiceIds)[0]}`,
    { cookie: adminCookie },
  );
  record("Invoice tersinkron setelah biaya tambahan ditambahkan", () => {
    assert.equal(invoiceAfterCharge.status, 200);
    assert.equal(Number(invoiceAfterCharge.body.data?.additionalCharges), 150_000);
    assert.equal(
      Number(invoiceAfterCharge.body.data?.totalAmount),
      Number(roomType.price) + 150_000,
    );
  });

  const blockedCheckOut = await request(
    `/api/check-out/${resBilling.id}`,
    {
      method: "POST",
      cookie: receptionistCookie,
      body: JSON.stringify({ roomStatusAfter: "CLEANING" }),
    },
  );
  record("Check-out diblokir jika masih ada sisa tagihan dan memberi detail tagihan", () => {
    assert.equal(blockedCheckOut.status, 400);
    assert.equal(blockedCheckOut.body.errors?.code, "UNPAID_BALANCE");
    assert.equal(
      Number(blockedCheckOut.body.errors?.billing?.remainingAmount),
      150_000,
    );
    assert.match(blockedCheckOut.body.message, /sisa tagihan/i);
  });

  const payCharge = await request<{ id: string }>("/api/payments", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: resBilling.id,
      amount: 150_000,
      paymentMethod: "QRIS",
      paymentType: "SETTLEMENT",
      paymentStatus: "SUCCESS",
      notes: `Pelunasan biaya tambahan uji ${runId}`,
    }),
  });
  record("Pelunasan biaya tambahan dapat dicatat setelah total tagihan diperbarui", () => {
    assert.equal(payCharge.status, 201);
    assert.ok(payCharge.body.data?.id);
    testPaymentIds.add(payCharge.body.data!.id);
  });

  const summaryAfterFullPayment = await request<SummaryPayload>(
    `/api/check-out/${resBilling.id}/summary`,
    { cookie: receptionistCookie },
  );
  record("Ringkasan check-out menunjukkan seluruh tagihan lunas", () => {
    assert.equal(summaryAfterFullPayment.status, 200);
    assert.equal(Number(summaryAfterFullPayment.body.data?.summary.remainingAmount), 0);
    assert.equal(Number(summaryAfterFullPayment.body.data?.summary.totalAmount), Number(roomType.price) + 150_000);
    assert.equal(summaryAfterFullPayment.body.data?.summary.canCheckOut, true);
  });

  // -----------------------------------------------------------------
  // 8. Check-out berhasil
  // -----------------------------------------------------------------
  const checkOutResult = await request<ReservationPayload>(
    `/api/check-out/${resBilling.id}`,
    {
      method: "POST",
      cookie: receptionistCookie,
      body: JSON.stringify({
        roomStatusAfter: "CLEANING",
        notes: `Check-out uji ${runId}`,
      }),
    },
  );

  record("Check-out berhasil diproses oleh Resepsionis (200)", () => {
    assert.equal(checkOutResult.status, 200);
    assert.equal(checkOutResult.body.data?.status, "CHECKED_OUT");
    assert.ok(checkOutResult.body.data?.checkOutAt);
    assert.equal(checkOutResult.body.data?.checkOutBy, receptionistUser.id);
    assert.equal(checkOutResult.body.data?.checkOutByUser?.name, receptionistUser.name);
    assert.match(checkOutResult.body.data?.notes ?? "", /\[Check-Out:/);
    assert.equal(
      Number(checkOutResult.body.data?.billingSummary?.totalAmount),
      Number(roomType.price) + 150_000,
    );
    assert.equal(Number(checkOutResult.body.data?.billingSummary?.remainingAmount), 0);
  });

  const roomAfterCheckOut = await prisma.room.findUnique({
    where: { id: roomBilling.id },
  });
  record("Check-out memperbarui status kamar menjadi CLEANING", () => {
    assert.equal(roomAfterCheckOut?.status, "CLEANING");
  });

  const doubleCheckOut = await request(
    `/api/check-out/${resBilling.id}`,
    {
      method: "POST",
      cookie: adminCookie,
      body: JSON.stringify({}),
    },
  );
  record("Check-out ganda pada reservasi yang sama ditolak (409)", () => {
    assert.equal(doubleCheckOut.status, 409);
    assert.equal(doubleCheckOut.body.errors?.code, "ALREADY_CHECKED_OUT");
  });

  const checkInAfterCheckOut = await request(
    `/api/check-in/${resBilling.id}`,
    {
      method: "POST",
      cookie: adminCookie,
      body: JSON.stringify({}),
    },
  );
  record("Check-in ulang reservasi yang sudah CHECKED_OUT ditolak (409)", () => {
    assert.equal(checkInAfterCheckOut.status, 409);
    assert.equal(checkInAfterCheckOut.body.errors?.code, "ALREADY_CHECKED_OUT");
  });

  // -----------------------------------------------------------------
  // 9. Check-out reservasi resCheckIn setelah pelunasan
  // -----------------------------------------------------------------
  const payCheckInStay = await request<{ id: string }>("/api/payments", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      reservationId: resCheckIn.id,
      amount: Number(roomType.price),
      paymentMethod: "TRANSFER",
      paymentType: "SETTLEMENT",
      paymentStatus: "SUCCESS",
      notes: `Pelunasan uji ${runId}`,
    }),
  });
  record("Pelunasan reservasi hasil check-in berhasil dicatat", () => {
    assert.equal(payCheckInStay.status, 201);
    assert.ok(payCheckInStay.body.data?.id);
    testPaymentIds.add(payCheckInStay.body.data!.id);
  });

  const checkOutCheckIn = await request<ReservationPayload>(
    `/api/check-out/${resCheckIn.id}`,
    {
      method: "POST",
      cookie: receptionistCookie,
      body: JSON.stringify({ roomStatusAfter: "AVAILABLE" }),
    },
  );
  record("Check-out dapat mengubah kamar menjadi AVAILABLE sesuai pilihan", () => {
    assert.equal(checkOutCheckIn.status, 200);
    assert.equal(checkOutCheckIn.body.data?.status, "CHECKED_OUT");
  });

  const roomAfterAvailable = await prisma.room.findUnique({
    where: { id: roomCheckIn.id },
  });
  record("Status kamar menjadi AVAILABLE setelah check-out dengan pilihan tersebut", () => {
    assert.equal(roomAfterAvailable?.status, "AVAILABLE");
  });

  // -----------------------------------------------------------------
  // 10. Override tagihan belum lunas hanya untuk Admin
  // -----------------------------------------------------------------
  const overrideByReceptionist = await request(
    `/api/check-out/${resOverride.id}`,
    {
      method: "POST",
      cookie: receptionistCookie,
      body: JSON.stringify({ overrideUnpaid: true }),
    },
  );
  record("Override tagihan belum lunas oleh Resepsionis ditolak (403)", () => {
    assert.equal(overrideByReceptionist.status, 403);
    assert.match(overrideByReceptionist.body.message, /hanya admin/i);
  });

  const overrideByAdmin = await request<ReservationPayload>(
    `/api/check-out/${resOverride.id}`,
    {
      method: "POST",
      cookie: adminCookie,
      body: JSON.stringify({
        overrideUnpaid: true,
        notes: `Override uji ${runId}`,
        roomStatusAfter: "CLEANING",
      }),
    },
  );
  record("Admin dapat melakukan override check-out dengan sisa tagihan", () => {
    assert.equal(overrideByAdmin.status, 200);
    assert.equal(overrideByAdmin.body.data?.status, "CHECKED_OUT");
    assert.equal(overrideByAdmin.body.data?.billingSummary?.overridden, true);
    assert.equal(
      Number(overrideByAdmin.body.data?.billingSummary?.remainingAmount),
      Number(roomType.price),
    );
  });

  // -----------------------------------------------------------------
  // 11. Activity Log
  // -----------------------------------------------------------------
  const checkInLogs = await prisma.activityLog.findMany({
    where: { entity: "reservation", entityId: resCheckIn.id },
    orderBy: { createdAt: "asc" },
  });
  record("Activity Log mencatat CHECK_IN lengkap dengan petugas", () => {
    const log = checkInLogs.find((item) => item.action === "CHECK_IN");
    assert.ok(log);
    assert.equal(log.userId, receptionistUser.id);
    assert.match(log.description ?? "", /Check-in reservasi/i);
    assert.match(log.description ?? "", new RegExp(receptionistUser.name));
  });

  const checkOutLogs = await prisma.activityLog.findMany({
    where: { entity: "reservation", entityId: resBilling.id },
    orderBy: { createdAt: "asc" },
  });
  record("Activity Log mencatat CHECK_OUT, ADD_ADDITIONAL_CHARGE, dan total tagihan", () => {
    const actions = checkOutLogs.map((item) => item.action);
    assert(actions.includes("ADD_ADDITIONAL_CHARGE"));
    const checkOutLog = checkOutLogs.find((item) => item.action === "CHECK_OUT");
    assert.ok(checkOutLog);
    assert.equal(checkOutLog.userId, receptionistUser.id);
    assert.match(checkOutLog.description ?? "", /Total tagihan Rp/i);
  });

  const roomLogs = await prisma.activityLog.findMany({
    where: {
      entity: "room",
      entityId: { in: [roomCheckIn.id, roomBilling.id, roomOverride.id] },
    },
  });
  record("Activity Log mencatat perubahan status kamar setelah check-in/out", () => {
    assert(roomLogs.some((item) => item.action === "UPDATE_ROOM_STATUS"));
    assert(
      roomLogs.some(
        (item) =>
          item.entityId === roomBilling.id &&
          (item.description ?? "").includes("CLEANING"),
      ),
    );
  });

  // -----------------------------------------------------------------
  // 12. Regression transisi status reservasi manual
  // -----------------------------------------------------------------
  const manualPendingCheckIn = await request(
    `/api/reservations/${resPending.id}/status`,
    {
      method: "PATCH",
      cookie: adminCookie,
      body: JSON.stringify({ status: "CHECKED_IN" }),
    },
  );
  record(
    "PATCH CHECKED_IN pada reservasi PENDING memakai validasi check-in (400 NOT_CONFIRMED)",
    () => {
      assert.equal(manualPendingCheckIn.status, 400);
      assert.equal(manualPendingCheckIn.body.errors?.code, "NOT_CONFIRMED");
      assert.match(manualPendingCheckIn.body.message, /belum dikonfirmasi/i);
    },
  );

  const manualCheckedOutToCheckedIn = await request(
    `/api/reservations/${resOverride.id}/status`,
    {
      method: "PATCH",
      cookie: adminCookie,
      body: JSON.stringify({ status: "CHECKED_IN" }),
    },
  );
  record(
    "PATCH CHECKED_IN pada reservasi CHECKED_OUT ditolak (409 ALREADY_CHECKED_OUT)",
    () => {
      assert.equal(manualCheckedOutToCheckedIn.status, 409);
      assert.equal(
        manualCheckedOutToCheckedIn.body.errors?.code,
        "ALREADY_CHECKED_OUT",
      );
    },
  );

  const manualConfirmedCheckIn = await request<ReservationPayload>(
    `/api/reservations/${resStatusFlow.id}/status`,
    {
      method: "PATCH",
      cookie: receptionistCookie,
      body: JSON.stringify({ status: "CHECKED_IN" }),
    },
  );
  record(
    "PATCH CHECKED_IN pada reservasi CONFIRMED menjalankan proses check-in lengkap",
    () => {
      assert.equal(manualConfirmedCheckIn.status, 200);
      assert.equal(manualConfirmedCheckIn.body.data?.status, "CHECKED_IN");
      assert.ok(manualConfirmedCheckIn.body.data?.checkInAt);
      assert.equal(manualConfirmedCheckIn.body.data?.checkInBy, receptionistUser.id);
      assert.equal(manualConfirmedCheckIn.body.data?.room.status, "OCCUPIED");
    },
  );

  const roomAfterManualCheckIn = await prisma.room.findUnique({
    where: { id: roomStatusFlow.id },
  });
  record("PATCH CHECKED_IN ikut memperbarui status kamar menjadi OCCUPIED", () => {
    assert.equal(roomAfterManualCheckIn?.status, "OCCUPIED");
  });

  const manualCheckedOutUnpaid = await request(
    `/api/reservations/${resStatusFlow.id}/status`,
    {
      method: "PATCH",
      cookie: receptionistCookie,
      body: JSON.stringify({ status: "CHECKED_OUT" }),
    },
  );
  record(
    "PATCH CHECKED_OUT pada reservasi dengan sisa tagihan diblokir (400 UNPAID_BALANCE)",
    () => {
      assert.equal(manualCheckedOutUnpaid.status, 400);
      assert.equal(manualCheckedOutUnpaid.body.errors?.code, "UNPAID_BALANCE");
      assert.match(manualCheckedOutUnpaid.body.message, /sisa tagihan/i);
    },
  );

  const resStatusFlowAfterPatch = await prisma.reservation.findUnique({
    where: { id: resStatusFlow.id },
  });
  record("PATCH CHECKED_OUT yang diblokir tidak mengubah status reservasi", () => {
    assert.equal(resStatusFlowAfterPatch?.status, "CHECKED_IN");
    assert.equal(resStatusFlowAfterPatch?.checkOutAt, null);
  });
} finally {
  console.log("\n--- Membersihkan data pengujian check-in/out sementara ---");
  try {
    const reservationIds = Array.from(testReservationIds);
    const roomIds = Array.from(testRoomIds);

    await prisma.activityLog.deleteMany({
      where: {
        OR: [
          { description: { contains: runId } },
          {
            entity: "reservation",
            entityId: { in: reservationIds },
          },
          { entity: "room", entityId: { in: roomIds } },
          {
            entity: "payment",
            entityId: { in: Array.from(testPaymentIds) },
          },
          {
            entity: "invoice",
            entityId: { in: Array.from(testInvoiceIds) },
          },
        ],
      },
    });

    if (testInvoiceIds.size > 0) {
      await prisma.invoice.deleteMany({
        where: { id: { in: Array.from(testInvoiceIds) } },
      });
    }

    if (testPaymentIds.size > 0) {
      await prisma.payment.deleteMany({
        where: { id: { in: Array.from(testPaymentIds) } },
      });
    }

    if (reservationIds.length > 0) {
      await prisma.additionalCharge.deleteMany({
        where: { reservationId: { in: reservationIds } },
      });
      await prisma.reservation.deleteMany({
        where: { id: { in: reservationIds } },
      });
    }

    if (roomIds.length > 0) {
      await prisma.room.deleteMany({
        where: { id: { in: roomIds } },
      });
    }

    if (testGuestIds.size > 0) {
      await prisma.guest.deleteMany({
        where: { id: { in: Array.from(testGuestIds) } },
      });
    }

    console.log(
      `Pembersihan: ${reservationIds.length} reservasi, ${roomIds.length} kamar, ${testPaymentIds.size} pembayaran, ${testInvoiceIds.size} invoice, ${testGuestIds.size} tamu.`,
    );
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
  console.log("SELURUH SKENARIO CHECK-IN / CHECK-OUT LOLOS DENGAN SUKSES!");
  process.exit(0);
}
