import assert from "node:assert/strict";

import { prisma } from "../src/lib/prisma.js";

/**
 * Smoke test manajemen reservasi (Tahap 7C).
 * Backend harus berjalan. Script tidak mencetak password, token, DATABASE_URL, atau hash.
 *
 * Seluruh data uji dibuat dengan identitas acak sementara dan dibersihkan pada akhir pengujian.
 */

const baseUrl =
  process.env.RESERVATION_TEST_BASE_URL ??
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

const testReservationIds = new Set<string>();
const testGuestIds = new Set<string>();

// Data rentang tanggal uji unik di masa depan agar tidak bentrok dengan data demo
const baseYear = 2029;
const date1 = `${baseYear}-05-10`;
const date2 = `${baseYear}-05-13`;
const date3 = `${baseYear}-05-15`;
const date4 = `${baseYear}-05-18`;

try {
  console.log(`\n=== MEMULAI SMOKE TEST RESERVATION (Run ID: ${runId}) ===\n`);

  // 1. Ambil data master yang sudah ada untuk pengujian
  const [roomStandard, roomDeluxe, adminUser] = await Promise.all([
    prisma.room.findFirst({
      where: { status: "AVAILABLE", roomType: { isActive: true } },
      include: { roomType: true },
      orderBy: { roomNumber: "asc" },
    }),
    prisma.room.findFirst({
      where: {
        status: "AVAILABLE",
        roomType: { isActive: true },
        NOT: { roomNumber: "101" },
      },
      include: { roomType: true },
      orderBy: { roomNumber: "desc" },
    }),
    prisma.user.findUnique({
      where: { email: adminEmail },
      select: { id: true },
    }),
  ]);

  if (!roomStandard || !roomDeluxe || !adminUser) {
    throw new Error(
      "Data master kamar (AVAILABLE) atau user admin tidak mencukupi untuk pengujian.",
    );
  }

  // Buat 2 tamu uji sementara langsung di DB agar mandiri
  const [guestA, guestB] = await Promise.all([
    prisma.guest.create({
      data: {
        fullName: `Tamu Uji Reservasi A ${runId}`,
        phone: `0811${String(Date.now()).slice(-8)}`,
        identityNumber: `RSV-GUEST-A-${runId}`,
      },
    }),
    prisma.guest.create({
      data: {
        fullName: `Tamu Uji Reservasi B ${runId}`,
        phone: `0812${String(Date.now() + 1).slice(-8)}`,
        identityNumber: `RSV-GUEST-B-${runId}`,
      },
    }),
  ]);
  testGuestIds.add(guestA.id);
  testGuestIds.add(guestB.id);

  // 2. Login akun Admin dan Resepsionis
  const adminLogin = await login(adminEmail, adminPassword);
  assert.equal(adminLogin.status, 200, "Login admin harus sukses");
  const adminCookie = adminLogin.cookie;

  const receptionistLogin = await login(receptionistEmail, receptionistPassword);
  assert.equal(
    receptionistLogin.status,
    200,
    "Login resepsionis harus sukses",
  );
  const receptionistCookie = receptionistLogin.cookie;

  // -------------------------------------------------------------
  // Test 1: Autentikasi & Otorisasi
  // -------------------------------------------------------------
  const unauthList = await request("/api/reservations");
  record("Akses GET /api/reservations tanpa token ditolak 401", () => {
    assert.equal(unauthList.status, 401);
  });

  const recepList = await request("/api/reservations", {
    cookie: receptionistCookie,
  });
  record("Resepsionis dapat mengakses GET /api/reservations (200)", () => {
    assert.equal(recepList.status, 200);
    assert.equal(recepList.body.success, true);
    assert(Array.isArray(recepList.body.data));
  });

  // -------------------------------------------------------------
  // Test 2: Validasi Pembuatan Reservasi
  // -------------------------------------------------------------
  const invalidDateRes = await request("/api/reservations", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      guestId: guestA.id,
      roomId: roomStandard.id,
      checkInDate: date2,
      checkOutDate: date1, // checkOut < checkIn
      numberOfGuests: 1,
    }),
  });
  record(
    "Membuat reservasi dengan check-out sebelum check-in ditolak 422",
    () => {
      assert.equal(invalidDateRes.status, 422);
      assert.equal(invalidDateRes.body.success, false);
    },
  );

  const exceedCapacityRes = await request("/api/reservations", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      guestId: guestA.id,
      roomId: roomStandard.id,
      checkInDate: date1,
      checkOutDate: date2,
      numberOfGuests: roomStandard.roomType.capacity + 10,
    }),
  });
  record(
    "Membuat reservasi dengan tamu melebihi kapasitas kamar ditolak 400",
    () => {
      assert.equal(exceedCapacityRes.status, 400);
      assert.equal(exceedCapacityRes.body.success, false);
    },
  );

  // -------------------------------------------------------------
  // Test 3: Pembuatan Reservasi Valid (Resepsionis)
  // -------------------------------------------------------------
  const createRes1 = await request<{
    id: string;
    reservationCode: string;
    status: string;
    subtotal: string;
    totalAmount: string;
    remainingAmount: string;
    numberOfNights: number;
  }>("/api/reservations", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      guestId: guestA.id,
      roomId: roomStandard.id,
      checkInDate: date1,
      checkOutDate: date2,
      numberOfGuests: 1,
      discount: 25000,
      tax: 10000,
      notes: "Catatan uji reservasi 1",
    }),
  });

  let res1Id = "";
  let res1Code = "";
  record("Resepsionis berhasil membuat reservasi valid (201)", () => {
    assert.equal(createRes1.status, 201);
    assert.equal(createRes1.body.success, true);
    assert(createRes1.body.data?.id);
    res1Id = createRes1.body.data!.id;
    res1Code = createRes1.body.data!.reservationCode;
    testReservationIds.add(res1Id);

    assert.equal(createRes1.body.data!.status, "PENDING");
    assert.equal(createRes1.body.data!.numberOfNights, 3);
  });

  // -------------------------------------------------------------
  // Test 4: Anti-Double Booking (Tolak reservasi tanggal bertabrakan)
  // -------------------------------------------------------------
  const overlapRes = await request("/api/reservations", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({
      guestId: guestB.id,
      roomId: roomStandard.id,
      checkInDate: `${baseYear}-05-11`, // di dalam rentang 10-13
      checkOutDate: `${baseYear}-05-14`,
      numberOfGuests: 1,
    }),
  });
  record(
    "Pembuatan reservasi pada kamar & tanggal yang bertabrakan ditolak 409",
    () => {
      assert.equal(overlapRes.status, 409);
      assert.equal(overlapRes.body.success, false);
    },
  );

  // -------------------------------------------------------------
  // Test 5: Back-to-Back Booking (Check-in = check-out sebelumnya diizinkan)
  // -------------------------------------------------------------
  const backToBackRes = await request<{
    id: string;
    reservationCode: string;
  }>("/api/reservations", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      guestId: guestB.id,
      roomId: roomStandard.id,
      checkInDate: date2, // Dimulai persis saat reservasi 1 checkout (2029-05-13)
      checkOutDate: date3, // 2029-05-15
      numberOfGuests: 1,
    }),
  });

  let res2Id = "";
  record(
    "Back-to-back booking (check-in sama dengan check-out sebelumnya) berhasil 201",
    () => {
      assert.equal(backToBackRes.status, 201);
      assert.equal(backToBackRes.body.success, true);
      assert(backToBackRes.body.data?.id);
      res2Id = backToBackRes.body.data!.id;
      testReservationIds.add(res2Id);
    },
  );

  // -------------------------------------------------------------
  // Test 6: GET Detail Reservasi
  // -------------------------------------------------------------
  const detailRes = await request<{
    id: string;
    reservationCode: string;
    guest: { fullName: string };
    room: { roomNumber: string };
    creator: { role: string };
  }>(`/api/reservations/${res1Id}`, {
    cookie: receptionistCookie,
  });
  record("Mengambil detail reservasi berdasarkan ID berhasil 200", () => {
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.success, true);
    assert.equal(detailRes.body.data?.id, res1Id);
    assert.equal(detailRes.body.data?.guest.fullName, guestA.fullName);
    assert.equal(
      detailRes.body.data?.room.roomNumber,
      roomStandard.roomNumber,
    );
  });

  const notFoundDetail = await request(
    "/api/reservations/non-existent-res-id",
    {
      cookie: receptionistCookie,
    },
  );
  record("Mengambil detail reservasi dengan ID tidak ada menghasilkan 404", () => {
    assert.equal(notFoundDetail.status, 404);
  });

  // -------------------------------------------------------------
  // Test 7: GET List Reservasi dengan Pencarian & Filter
  // -------------------------------------------------------------
  const searchCodeRes = await request<unknown[]>(
    `/api/reservations?q=${encodeURIComponent(res1Code)}`,
    {
      cookie: receptionistCookie,
    },
  );
  record(
    "Pencarian reservasi berdasarkan reservationCode berhasil ditemukan",
    () => {
      assert.equal(searchCodeRes.status, 200);
      assert.equal(searchCodeRes.body.data?.length, 1);
    },
  );

  const searchGuestRes = await request<unknown[]>(
    `/api/reservations?q=${encodeURIComponent(guestA.fullName)}`,
    {
      cookie: receptionistCookie,
    },
  );
  record("Pencarian reservasi berdasarkan nama tamu berhasil", () => {
    assert.equal(searchGuestRes.status, 200);
    assert(searchGuestRes.body.data && searchGuestRes.body.data.length >= 1);
  });

  const filterStatusRes = await request<unknown[]>(
    "/api/reservations?status=PENDING",
    {
      cookie: receptionistCookie,
    },
  );
  record("Filter reservasi berdasarkan status PENDING berhasil", () => {
    assert.equal(filterStatusRes.status, 200);
    assert(filterStatusRes.body.data && filterStatusRes.body.data.length >= 1);
  });

  // -------------------------------------------------------------
  // Test 8: PUT Update Reservasi
  // -------------------------------------------------------------
  // Coba update res1 agar bentrok dengan res2 (di kamar yang sama pada date2 sampai date3) -> harus ditolak 409
  const updateConflictRes = await request(`/api/reservations/${res1Id}`, {
    method: "PUT",
    cookie: receptionistCookie,
    body: JSON.stringify({
      checkInDate: date2,
      checkOutDate: date3,
    }),
  });
  record("Mengubah tanggal reservasi menjadi bentrok ditolak 409", () => {
    assert.equal(updateConflictRes.status, 409);
  });

  // Update kamar res1 ke kamar deluxe (berhasil)
  const updateRoomRes = await request<{
    id: string;
    roomId: string;
    notes: string;
  }>(`/api/reservations/${res1Id}`, {
    method: "PUT",
    cookie: receptionistCookie,
    body: JSON.stringify({
      roomId: roomDeluxe.id,
      notes: "Kamar dipindahkan ke Deluxe atas permintaan tamu.",
    }),
  });
  record("Memperbarui kamar reservasi berhasil (200)", () => {
    assert.equal(updateRoomRes.status, 200);
    assert.equal(updateRoomRes.body.data?.roomId, roomDeluxe.id);
    assert.equal(
      updateRoomRes.body.data?.notes,
      "Kamar dipindahkan ke Deluxe atas permintaan tamu.",
    );
  });

  // -------------------------------------------------------------
  // Test 9: PATCH Update Status Reservasi
  // -------------------------------------------------------------
  // Transisi PENDING -> CONFIRMED
  const confirmRes = await request<{
    id: string;
    status: string;
  }>(`/api/reservations/${res1Id}/status`, {
    method: "PATCH",
    cookie: receptionistCookie,
    body: JSON.stringify({
      status: "CONFIRMED",
      notes: "Tamu telah membayar uang muka.",
    }),
  });
  record("Mengubah status reservasi ke CONFIRMED berhasil (200)", () => {
    assert.equal(confirmRes.status, 200);
    assert.equal(confirmRes.body.data?.status, "CONFIRMED");
  });

  // Transisi ilegal: CONFIRMED tidak boleh langsung CHECKED_OUT
  const illegalTransitionRes = await request(
    `/api/reservations/${res1Id}/status`,
    {
      method: "PATCH",
      cookie: receptionistCookie,
      body: JSON.stringify({
        status: "CHECKED_OUT",
      }),
    },
  );
  record("Transisi status ilegal (CONFIRMED -> CHECKED_OUT) ditolak 400", () => {
    assert.equal(illegalTransitionRes.status, 400);
  });

  // Pembatalan reservasi (CONFIRMED -> CANCELLED)
  const cancelRes = await request<{
    id: string;
    status: string;
  }>(`/api/reservations/${res2Id}/status`, {
    method: "PATCH",
    cookie: receptionistCookie,
    body: JSON.stringify({
      status: "CANCELLED",
      notes: "Tamu membatalkan perjalanan.",
    }),
  });
  record("Membatalkan reservasi (CANCELLED) berhasil (200)", () => {
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data?.status, "CANCELLED");
  });

  // Pembatalan membebaskan kamar: Coba pesan kamar standard pada rentang res2 yang dibatalkan
  const reuseCancelledSlotRes = await request<{
    id: string;
    status: string;
  }>("/api/reservations", {
    method: "POST",
    cookie: receptionistCookie,
    body: JSON.stringify({
      guestId: guestA.id,
      roomId: roomStandard.id,
      checkInDate: date2,
      checkOutDate: date3,
      numberOfGuests: 1,
    }),
  });
  record(
    "Kamar pada slot reservasi yang berstatus CANCELLED dapat dipesan kembali (201)",
    () => {
      assert.equal(reuseCancelledSlotRes.status, 201);
      assert.equal(reuseCancelledSlotRes.body.success, true);
      if (reuseCancelledSlotRes.body.data?.id) {
        testReservationIds.add(reuseCancelledSlotRes.body.data.id);
      }
    },
  );

  // -------------------------------------------------------------
  // Test 10: Proteksi Integritas DELETE Reservasi
  // -------------------------------------------------------------
  // 10a. Resepsionis mencoba DELETE ditolak 403 (Admin only)
  const recepDelete = await request(`/api/reservations/${res1Id}`, {
    method: "DELETE",
    cookie: receptionistCookie,
  });
  record("Resepsionis mencoba menghapus reservasi ditolak 403", () => {
    assert.equal(recepDelete.status, 403);
  });

  // 10b. Admin mencoba DELETE reservasi yang statusnya CONFIRMED ditolak 400
  const adminDeleteConfirmed = await request(`/api/reservations/${res1Id}`, {
    method: "DELETE",
    cookie: adminCookie,
  });
  record(
    "Menghapus reservasi aktif selain PENDING ditolak 400 (disarankan CANCELLED)",
    () => {
      assert.equal(adminDeleteConfirmed.status, 400);
      assert.match(adminDeleteConfirmed.body.message, /hanya reservasi berstatus pending/i);
    },
  );

  // 10c. Buat reservasi PENDING dummy, lalu Admin menghapusnya -> harus berhasil 200
  const dummyRes = await request<{ id: string }>("/api/reservations", {
    method: "POST",
    cookie: adminCookie,
    body: JSON.stringify({
      guestId: guestB.id,
      roomId: roomStandard.id,
      checkInDate: date3,
      checkOutDate: date4,
      numberOfGuests: 1,
    }),
  });
  assert.equal(dummyRes.status, 201);
  const dummyId = dummyRes.body.data!.id;

  const adminDeletePending = await request(`/api/reservations/${dummyId}`, {
    method: "DELETE",
    cookie: adminCookie,
  });
  record(
    "Admin menghapus reservasi berstatus PENDING tanpa transaksi berhasil (200)",
    () => {
      assert.equal(adminDeletePending.status, 200);
      assert.equal(adminDeletePending.body.success, true);
    },
  );

  // -------------------------------------------------------------
  // Test 11: Audit Log Terverifikasi
  // -------------------------------------------------------------
  const auditLogs = await prisma.activityLog.findMany({
    where: {
      entity: "reservation",
      entityId: { in: Array.from(testReservationIds) },
    },
  });
  record("ActivityLog mencatat operasi CREATE, UPDATE, dan STATUS reservasi", () => {
    const actions = auditLogs.map((log) => log.action);
    assert(actions.includes("CREATE_RESERVATION"), "Harus ada CREATE_RESERVATION");
    assert(actions.includes("UPDATE_RESERVATION"), "Harus ada UPDATE_RESERVATION");
    assert(actions.includes("CANCEL_RESERVATION"), "Harus ada CANCEL_RESERVATION");
  });
} finally {
  console.log("\n--- Membersihkan data pengujian sementara ---");
  try {
    if (testReservationIds.size > 0) {
      // Hapus activity logs terkait reservasi uji
      await prisma.activityLog.deleteMany({
        where: {
          entity: "reservation",
          entityId: { in: Array.from(testReservationIds) },
        },
      });
      // Hapus reservasi uji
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
  console.log("SELURUH SKENARIO RESERVATION LOLOS DENGAN SUKSES!");
  process.exit(0);
}

