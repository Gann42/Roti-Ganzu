import assert from "node:assert/strict";

import { prisma } from "../src/lib/prisma.js";

/**
 * Smoke test manajemen tamu.
 * Backend harus berjalan. Script tidak mencetak password, token, atau hash.
 *
 * Data uji dibuat dengan awalan unik lalu dihapus kembali. Tamu contoh dari
 * seed hanya dibaca dan tidak diubah. Reservasi sementara dipakai khusus untuk
 * menguji larangan menghapus tamu yang masih memiliki riwayat reservasi.
 */

const baseUrl =
  process.env.GUEST_TEST_BASE_URL ??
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

interface GuestPayload {
  id: string;
  fullName: string;
  email: string | null;
  phone: string;
  identityNumber: string | null;
  address: string | null;
  _count: { reservations: number };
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
const guestName = `Tamu Uji ${runId}`;
const guestEmail = `Tamu.${runId}@Example.Test`;
const normalizedEmail = guestEmail.toLowerCase();
const guestPhone = `0812${String(Date.now()).slice(-8)}`;
const formattedPhone = `${guestPhone.slice(0, 4)} ${guestPhone.slice(4, 8)} ${guestPhone.slice(8)}`;
const identityNumber = `QA-GUEST-${runId}`;
const secondGuestName = `Tamu Kedua ${runId}`;
const updatedSecondGuestName = `Tamu Kedua Diperbarui ${runId}`;
const updatedSecondGuestEmail = `kedua.diperbarui.${runId.toLowerCase()}@example.test`;
const secondPhone = `0813${String(Date.now() + 1).slice(-8)}`;
const protectedGuestName = `Tamu Reservasi ${runId}`;
const protectedGuestEmail = `reservasi.${runId}@example.test`;
const protectedPhone = `0819${String(Date.now() + 2).slice(-8)}`;

function guestPayload(overrides: Record<string, unknown> = {}) {
  return {
    fullName: guestName,
    email: guestEmail,
    phone: formattedPhone,
    identityNumber: `  ${identityNumber}  `,
    address: "Alamat tamu uji sementara.",
    ...overrides,
  };
}

function searchPath(q: string) {
  return `/api/guests?q=${encodeURIComponent(q)}`;
}

const [seedGuest, fixtureRoom, adminUser] = await Promise.all([
  prisma.guest.findUnique({
    where: { identityNumber: "DEMO-KTP-0001" },
    select: { id: true, fullName: true },
  }),
  prisma.room.findFirst({
    where: { roomNumber: "101" },
    select: { id: true },
  }),
  prisma.user.findUnique({
    where: { email: adminEmail },
    select: { id: true },
  }),
]);

const guestIds = new Set<string>();
let reservationId: string | undefined;

function trackGuest(id: string | undefined) {
  if (id) {
    guestIds.add(id);
  }
}

async function cleanup() {
  if (reservationId) {
    await prisma.reservation
      .deleteMany({ where: { id: reservationId } })
      .catch(() => {});
  }

  const ids = [...guestIds];

  if (ids.length > 0) {
    // Reservasi harus dihapus lebih dahulu karena relasinya memakai Restrict.
    await prisma.reservation
      .deleteMany({ where: { guestId: { in: ids } } })
      .catch(() => {});
    await prisma.activityLog
      .deleteMany({ where: { entity: "guest", entityId: { in: ids } } })
      .catch(() => {});
    await prisma.guest
      .deleteMany({ where: { id: { in: ids } } })
      .catch(() => {});
  }
}

async function main() {
  console.log(`[guest-test] Menguji API di ${baseUrl}`);

  const adminLogin = await login(adminEmail, adminPassword);
  const receptionistLogin = await login(
    receptionistEmail,
    receptionistPassword,
  );

  assert.equal(adminLogin.status, 200, "Login Admin gagal.");
  assert.equal(receptionistLogin.status, 200, "Login Resepsionis gagal.");
  assert.ok(adminLogin.cookie, "Cookie Admin tidak tersedia.");
  assert.ok(receptionistLogin.cookie, "Cookie Resepsionis tidak tersedia.");

  record("Data awal tamu contoh tersedia", () => {
    assert.ok(seedGuest, "Tamu contoh seed tidak ditemukan.");
    assert.equal(seedGuest?.fullName, "Tamu Contoh Pohon Inn");
  });

  if (!seedGuest || !fixtureRoom || !adminUser) {
    throw new Error(
      "Data awal tidak lengkap. Jalankan seed terlebih dahulu dan pastikan kamar 101 tersedia.",
    );
  }

  const unauthenticatedList = await request("/api/guests");
  record("GET /api/guests tanpa token ditolak (401)", () => {
    assert.equal(unauthenticatedList.status, 401);
    assert.equal(unauthenticatedList.body.success, false);
  });

  const invalidTokenList = await request("/api/guests", {
    headers: { Authorization: "Bearer token-palsu" },
  });
  record("GET /api/guests dengan token tidak valid ditolak (401)", () => {
    assert.equal(invalidTokenList.status, 401);
    assert.equal(invalidTokenList.body.success, false);
  });

  const paginatedList = await request<GuestPayload[]>(
    "/api/guests?page=1&pageSize=2",
    { cookie: receptionistLogin.cookie },
  );
  record("Resepsionis dapat melihat daftar tamu dengan pagination", () => {
    assert.equal(paginatedList.status, 200);
    assert.equal(paginatedList.body.success, true);
    assert.ok(Array.isArray(paginatedList.body.data));
    assert.ok((paginatedList.body.data?.length ?? 0) <= 2);
    assert.equal(paginatedList.body.meta?.page, 1);
    assert.equal(paginatedList.body.meta?.pageSize, 2);
    assert.ok(Number(paginatedList.body.meta?.total) >= 1);
    assert.ok(Number(paginatedList.body.meta?.totalPages) >= 1);
  });

  const invalidPage = await request("/api/guests?page=0", {
    cookie: receptionistLogin.cookie,
  });
  record("Pagination dengan halaman tidak valid ditolak (422)", () => {
    assert.equal(invalidPage.status, 422);
    assert.equal(invalidPage.body.success, false);
  });

  const invalidPageSize = await request("/api/guests?pageSize=101", {
    cookie: receptionistLogin.cookie,
  });
  record("Pagination dengan pageSize melebihi 100 ditolak (422)", () => {
    assert.equal(invalidPageSize.status, 422);
    assert.equal(invalidPageSize.body.success, false);
  });

  const v1List = await request<GuestPayload[]>(
    "/api/v1/guests?page=1&pageSize=2",
    { cookie: receptionistLogin.cookie },
  );
  record("Alias /api/v1/guests mendukung pagination", () => {
    assert.equal(v1List.status, 200);
    assert.ok(Array.isArray(v1List.body.data));
    assert.equal(v1List.body.meta?.page, 1);
    assert.equal(v1List.body.meta?.pageSize, 2);
  });

  // 1. Resepsionis menambahkan tamu.
  const createGuest = await request<GuestPayload>("/api/guests", {
    method: "POST",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify(guestPayload({ fullName: `  ${guestName}  ` })),
  });
  record("Resepsionis berhasil menambahkan tamu", () => {
    assert.equal(createGuest.status, 201);
    assert.equal(createGuest.body.success, true);
    assert.equal(createGuest.body.data?.fullName, guestName);
    assert.equal(createGuest.body.data?.email, normalizedEmail);
    assert.equal(createGuest.body.data?.phone, guestPhone);
    assert.equal(createGuest.body.data?.identityNumber, identityNumber);
    assert.equal(createGuest.body.data?._count.reservations, 0);
  });

  const firstGuestId = createGuest.body.data?.id;
  trackGuest(firstGuestId);

  if (!firstGuestId) {
    throw new Error("Tamu uji pertama tidak berhasil dibuat.");
  }

  const createLogCount = await prisma.activityLog.count({
    where: {
      entity: "guest",
      entityId: firstGuestId,
      action: "CREATE_GUEST",
    },
  });
  record("Pembuatan tamu tercatat di activity_logs", () => {
    assert.equal(createLogCount, 1);
  });

  const detail = await request<GuestPayload>(`/api/guests/${firstGuestId}`, {
    cookie: receptionistLogin.cookie,
  });
  record("Resepsionis dapat melihat detail tamu", () => {
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data?.id, firstGuestId);
    assert.equal(detail.body.data?.fullName, guestName);
    assert.equal(detail.body.data?._count.reservations, 0);
  });

  const missingDetail = await request("/api/guests/id-tidak-ada", {
    cookie: adminLogin.cookie,
  });
  record("GET detail tamu yang tidak ada menghasilkan 404", () => {
    assert.equal(missingDetail.status, 404);
    assert.equal(missingDetail.body.success, false);
  });

  const searchByName = await request<GuestPayload[]>(
    searchPath(guestName.slice(0, 12)),
    { cookie: receptionistLogin.cookie },
  );
  record("Pencarian tamu berdasarkan nama berjalan", () => {
    assert.equal(searchByName.status, 200);
    assert.ok(
      searchByName.body.data?.some((guest) => guest.id === firstGuestId),
      "Tamu uji harus muncul pada hasil pencarian nama.",
    );
  });

  const searchByEmail = await request<GuestPayload[]>(
    searchPath(guestEmail.toUpperCase()),
    { cookie: receptionistLogin.cookie },
  );
  record("Pencarian tamu berdasarkan email tidak membedakan kapitalisasi", () => {
    assert.equal(searchByEmail.status, 200);
    assert.ok(
      searchByEmail.body.data?.some((guest) => guest.id === firstGuestId),
      "Tamu uji harus muncul pada hasil pencarian email.",
    );
  });

  const searchByPhone = await request<GuestPayload[]>(
    searchPath(formattedPhone),
    { cookie: receptionistLogin.cookie },
  );
  record("Pencarian tamu berdasarkan nomor telepon berformat berjalan", () => {
    assert.equal(searchByPhone.status, 200);
    assert.ok(
      searchByPhone.body.data?.some((guest) => guest.id === firstGuestId),
      "Tamu uji harus muncul pada hasil pencarian telepon.",
    );
  });

  const searchByIdentity = await request<GuestPayload[]>(
    searchPath(identityNumber.toLowerCase()),
    { cookie: receptionistLogin.cookie },
  );
  record("Pencarian tamu berdasarkan nomor identitas berjalan", () => {
    assert.equal(searchByIdentity.status, 200);
    assert.ok(
      searchByIdentity.body.data?.some((guest) => guest.id === firstGuestId),
      "Tamu uji harus muncul pada hasil pencarian identitas.",
    );
  });

  const searchNoMatch = await request<GuestPayload[]>(
    searchPath(`tidak-ada-${runId}`),
    { cookie: receptionistLogin.cookie },
  );
  record("Pencarian tanpa hasil mengembalikan daftar kosong", () => {
    assert.equal(searchNoMatch.status, 200);
    assert.equal(searchNoMatch.body.data?.length, 0);
    assert.equal(searchNoMatch.body.meta?.total, 0);
  });

  // 2. Admin menambahkan tamu kedua. Email dan telepon boleh sama karena tidak
  // diberi constraint unik; kolom opsional kosong disimpan sebagai null.
  const createSecond = await request<GuestPayload>("/api/guests", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify(
      guestPayload({
        fullName: secondGuestName,
        email: guestEmail,
        phone: guestPhone,
        identityNumber: "",
        address: "",
      }),
    ),
  });
  record("Admin berhasil menambahkan tamu dengan email dan telepon sama", () => {
    assert.equal(createSecond.status, 201);
    assert.equal(createSecond.body.data?.fullName, secondGuestName);
    assert.equal(createSecond.body.data?.email, normalizedEmail);
    assert.equal(createSecond.body.data?.identityNumber, null);
    assert.equal(createSecond.body.data?.address, null);
  });

  const secondGuestId = createSecond.body.data?.id;
  trackGuest(secondGuestId);

  if (!secondGuestId) {
    throw new Error("Tamu uji kedua tidak berhasil dibuat.");
  }

  const missingName = await request("/api/guests", {
    method: "POST",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify(guestPayload({ fullName: undefined })),
  });
  record("Tamu tanpa nama ditolak (422)", () => {
    assert.equal(missingName.status, 422);
    assert.equal(missingName.body.success, false);
  });

  const shortName = await request("/api/guests", {
    method: "POST",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify(guestPayload({ fullName: "A" })),
  });
  record("Nama tamu terlalu pendek ditolak (422)", () => {
    assert.equal(shortName.status, 422);
    assert.equal(shortName.body.success, false);
  });

  const invalidEmail = await request("/api/guests", {
    method: "POST",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify(guestPayload({ email: "bukan-email" })),
  });
  record("Format email tamu tidak valid ditolak (422)", () => {
    assert.equal(invalidEmail.status, 422);
    assert.equal(invalidEmail.body.success, false);
  });

  const invalidPhone = await request("/api/guests", {
    method: "POST",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify(guestPayload({ phone: "abc12345" })),
  });
  record("Format nomor telepon tidak valid ditolak (422)", () => {
    assert.equal(invalidPhone.status, 422);
    assert.equal(invalidPhone.body.success, false);
  });

  const missingPhone = await request("/api/guests", {
    method: "POST",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify(guestPayload({ phone: undefined })),
  });
  record("Tamu tanpa nomor telepon ditolak (422)", () => {
    assert.equal(missingPhone.status, 422);
    assert.equal(missingPhone.body.success, false);
  });

  const shortIdentity = await request("/api/guests", {
    method: "POST",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify(guestPayload({ identityNumber: "AB" })),
  });
  record("Nomor identitas terlalu pendek ditolak (422)", () => {
    assert.equal(shortIdentity.status, 422);
    assert.equal(shortIdentity.body.success, false);
  });

  const duplicateIdentity = await request("/api/guests", {
    method: "POST",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify(
      guestPayload({
        fullName: `Tamu Duplikat ${runId}`,
        email: `duplikat.${runId}@example.test`,
        phone: `0821${String(Date.now() + 3).slice(-8)}`,
        identityNumber: identityNumber.toLowerCase(),
      }),
    ),
  });
  record("Nomor identitas duplikat ditolak (409)", () => {
    assert.equal(duplicateIdentity.status, 409);
    assert.equal(duplicateIdentity.body.success, false);
  });

  const createLogAfterConflict = await prisma.activityLog.count({
    where: {
      entity: "guest",
      entityId: firstGuestId,
      action: "CREATE_GUEST",
    },
  });
  record("Percobaan gagal tidak menambah activity log", () => {
    assert.equal(createLogAfterConflict, 1);
  });

  // 3. Resepsionis mengubah tamu kedua.
  const updateSecond = await request<GuestPayload>(
    `/api/guests/${secondGuestId}`,
    {
      method: "PUT",
      cookie: receptionistLogin.cookie,
      body: JSON.stringify({
        fullName: updatedSecondGuestName,
        email: updatedSecondGuestEmail.toUpperCase(),
        phone: secondPhone,
        identityNumber: "",
        address: "Alamat setelah diperbarui.",
      }),
    },
  );
  record("Resepsionis berhasil mengubah data tamu", () => {
    assert.equal(updateSecond.status, 200);
    assert.equal(updateSecond.body.data?.fullName, updatedSecondGuestName);
    assert.equal(updateSecond.body.data?.email, updatedSecondGuestEmail);
    assert.equal(updateSecond.body.data?.phone, secondPhone);
    assert.equal(updateSecond.body.data?.identityNumber, null);
    assert.equal(updateSecond.body.data?.address, "Alamat setelah diperbarui.");
  });

  const storedSecond = await prisma.guest.findUnique({
    where: { id: secondGuestId },
    select: { fullName: true, email: true, phone: true, address: true },
  });
  record("Perubahan tamu tersimpan di PostgreSQL", () => {
    assert.equal(storedSecond?.fullName, updatedSecondGuestName);
    assert.equal(storedSecond?.email, updatedSecondGuestEmail);
    assert.equal(storedSecond?.phone, secondPhone);
    assert.equal(storedSecond?.address, "Alamat setelah diperbarui.");
  });

  const updateLogCount = await prisma.activityLog.count({
    where: {
      entity: "guest",
      entityId: secondGuestId,
      action: "UPDATE_GUEST",
    },
  });
  record("Perubahan tamu tercatat di activity_logs", () => {
    assert.equal(updateLogCount, 1);
  });

  const invalidUpdateEmail = await request(`/api/guests/${secondGuestId}`, {
    method: "PUT",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify({
      fullName: updatedSecondGuestName,
      email: "email-salah",
      phone: secondPhone,
    }),
  });
  record("Email tidak valid saat PUT ditolak (422)", () => {
    assert.equal(invalidUpdateEmail.status, 422);
    assert.equal(invalidUpdateEmail.body.success, false);
  });

  const invalidUpdatePhone = await request(`/api/guests/${secondGuestId}`, {
    method: "PUT",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify({
      fullName: updatedSecondGuestName,
      email: updatedSecondGuestEmail,
      phone: "telepon-salah",
    }),
  });
  record("Nomor telepon tidak valid saat PUT ditolak (422)", () => {
    assert.equal(invalidUpdatePhone.status, 422);
    assert.equal(invalidUpdatePhone.body.success, false);
  });

  const updateMissing = await request("/api/guests/id-tidak-ada", {
    method: "PUT",
    cookie: adminLogin.cookie,
    body: JSON.stringify(guestPayload()),
  });
  record("PUT tamu yang tidak ada menghasilkan 404", () => {
    assert.equal(updateMissing.status, 404);
    assert.equal(updateMissing.body.success, false);
  });

  const duplicateIdentityUpdate = await request(
    `/api/guests/${secondGuestId}`,
    {
      method: "PUT",
      cookie: adminLogin.cookie,
      body: JSON.stringify({
        fullName: updatedSecondGuestName,
        email: updatedSecondGuestEmail,
        phone: secondPhone,
        identityNumber: identityNumber.toLowerCase(),
      }),
    },
  );
  record("Nomor identitas duplikat saat PUT ditolak (409)", () => {
    assert.equal(duplicateIdentityUpdate.status, 409);
    assert.equal(duplicateIdentityUpdate.body.success, false);
  });

  const secondIdentityAfterConflict = await prisma.guest.findUnique({
    where: { id: secondGuestId },
    select: { identityNumber: true },
  });
  record("Tamu yang gagal diubah tetap tanpa nomor identitas", () => {
    assert.equal(secondIdentityAfterConflict?.identityNumber, null);
  });

  // 4. Tamu dengan riwayat reservasi tidak boleh dihapus.
  const createProtected = await request<GuestPayload>("/api/guests", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify({
      fullName: protectedGuestName,
      email: protectedGuestEmail,
      phone: protectedPhone,
      identityNumber: "",
      address: "Tamu untuk menguji proteksi penghapusan.",
    }),
  });
  record("Admin berhasil menambahkan tamu untuk uji proteksi", () => {
    assert.equal(createProtected.status, 201);
    assert.equal(createProtected.body.data?.fullName, protectedGuestName);
  });

  const protectedGuestId = createProtected.body.data?.id;
  trackGuest(protectedGuestId);

  if (!protectedGuestId) {
    throw new Error("Tamu uji proteksi tidak berhasil dibuat.");
  }

  const reservation = await prisma.reservation.create({
    data: {
      reservationCode: `RSV-QA-${runId}`,
      guestId: protectedGuestId,
      roomId: fixtureRoom.id,
      checkInDate: new Date("2099-01-01T00:00:00.000Z"),
      checkOutDate: new Date("2099-01-02T00:00:00.000Z"),
      numberOfGuests: 2,
      numberOfNights: 1,
      roomPrice: 350_000,
      subtotal: 350_000,
      discount: 0,
      tax: 0,
      totalAmount: 350_000,
      paidAmount: 0,
      remainingAmount: 350_000,
      status: "PENDING",
      notes: "Reservasi sementara untuk smoke test tamu.",
      createdBy: adminUser.id,
    },
    select: { id: true },
  });
  reservationId = reservation.id;

  const deleteProtected = await request(`/api/guests/${protectedGuestId}`, {
    method: "DELETE",
    cookie: receptionistLogin.cookie,
  });
  record("Tamu dengan riwayat reservasi tidak dapat dihapus (409)", () => {
    assert.equal(deleteProtected.status, 409);
    assert.equal(deleteProtected.body.success, false);
    assert.match(deleteProtected.body.message, /reservasi/i);
  });

  const protectedStillExists = await prisma.guest.count({
    where: { id: protectedGuestId },
  });
  record("Tamu yang gagal dihapus tetap ada di database", () => {
    assert.equal(protectedStillExists, 1);
  });

  const protectedDetail = await request<GuestPayload>(
    `/api/guests/${protectedGuestId}`,
    { cookie: adminLogin.cookie },
  );
  record("Detail tamu menunjukkan jumlah riwayat reservasi", () => {
    assert.equal(protectedDetail.status, 200);
    assert.equal(protectedDetail.body.data?._count.reservations, 1);
  });

  // 5. Admin menghapus tamu tanpa reservasi.
  const deleteSecond = await request<{ id: string; fullName: string }>(
    `/api/guests/${secondGuestId}`,
    { method: "DELETE", cookie: adminLogin.cookie },
  );
  record("Admin dapat menghapus tamu tanpa reservasi", () => {
    assert.equal(deleteSecond.status, 200);
    assert.equal(deleteSecond.body.success, true);
    assert.equal(deleteSecond.body.data?.id, secondGuestId);
    assert.equal(deleteSecond.body.data?.fullName, updatedSecondGuestName);
  });

  const deleteSecondLog = await prisma.activityLog.count({
    where: {
      entity: "guest",
      entityId: secondGuestId,
      action: "DELETE_GUEST",
    },
  });
  record("Penghapusan tamu tercatat di activity_logs", () => {
    assert.equal(deleteSecondLog, 1);
  });

  const deletedSecondDetail = await request(`/api/guests/${secondGuestId}`, {
    cookie: adminLogin.cookie,
  });
  record("Tamu yang sudah dihapus menghasilkan 404", () => {
    assert.equal(deletedSecondDetail.status, 404);
    assert.equal(deletedSecondDetail.body.success, false);
  });

  // 6. Resepsionis juga berwenang menghapus tamu tanpa reservasi.
  const deleteFirst = await request<{ id: string; fullName: string }>(
    `/api/guests/${firstGuestId}`,
    { method: "DELETE", cookie: receptionistLogin.cookie },
  );
  record("Resepsionis dapat menghapus tamu tanpa reservasi", () => {
    assert.equal(deleteFirst.status, 200);
    assert.equal(deleteFirst.body.success, true);
    assert.equal(deleteFirst.body.data?.id, firstGuestId);
    assert.equal(deleteFirst.body.data?.fullName, guestName);
  });

  const deleteMissing = await request("/api/guests/id-tidak-ada", {
    method: "DELETE",
    cookie: adminLogin.cookie,
  });
  record("DELETE tamu yang tidak ada menghasilkan 404", () => {
    assert.equal(deleteMissing.status, 404);
    assert.equal(deleteMissing.body.success, false);
  });

  const deletedIds = [firstGuestId, secondGuestId];
  const remainingDeleted = await prisma.guest.count({
    where: { id: { in: deletedIds } },
  });
  record("Tamu yang dihapus tidak tersisa di database", () => {
    assert.equal(remainingDeleted, 0);
  });

  const seedGuestAfter = await prisma.guest.findUnique({
    where: { identityNumber: "DEMO-KTP-0001" },
    select: { id: true, fullName: true },
  });
  record("Tamu contoh seed tidak berubah", () => {
    assert.equal(seedGuestAfter?.id, seedGuest.id);
    assert.equal(seedGuestAfter?.fullName, "Tamu Contoh Pohon Inn");
  });

  console.log(`[guest-test] Selesai: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    console.error(`[guest-test] Gagal: ${failures.join("; ")}`);
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (error) {
  console.error(
    "[guest-test] Error tak terduga:",
    error instanceof Error ? error.message : String(error),
  );
  process.exitCode = 1;
} finally {
  await cleanup();
  await prisma.$disconnect();
}
