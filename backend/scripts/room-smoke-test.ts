import assert from "node:assert/strict";

import { prisma } from "../src/lib/prisma.js";

/**
 * Smoke test manajemen kamar dan tipe kamar.
 * Backend harus berjalan. Script tidak mencetak password, token, atau hash.
 *
 * Data uji dibuat dengan awalan unik lalu dihapus kembali, termasuk reservasi
 * sementara yang dipakai untuk menguji larangan hard delete.
 */

const baseUrl =
  process.env.ROOM_TEST_BASE_URL ??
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

interface RoomPayload {
  id: string;
  roomNumber: string;
  floor: number;
  status: string;
  description: string | null;
  roomTypeId: string;
  roomType: {
    id: string;
    name: string;
    price: string;
    capacity: number;
    facilities: string[];
  };
  _count: { reservations: number };
}

interface RoomTypePayload {
  id: string;
  name: string;
  price: string;
  capacity: number;
  size: number;
  facilities: string[];
  isActive: boolean;
}

interface ReservationPayload {
  id: string;
  reservationCode: string;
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

function roomTypePayload(overrides: Record<string, unknown> = {}) {
  return {
    name: `Test Type ${runId}`,
    description: "Tipe kamar sementara untuk smoke test.",
    capacity: 2,
    size: 26,
    facilities: ["AC", "WiFi"],
    price: 275_000,
    image: null,
    ...overrides,
  };
}

function roomPayload(
  roomNumber: string,
  roomTypeId: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    roomNumber,
    roomTypeId,
    floor: 9,
    status: "AVAILABLE",
    description: "Kamar sementara untuk smoke test.",
    ...overrides,
  };
}

const runId = `${Date.now().toString(36)}${Math.random()
  .toString(36)
  .slice(2, 6)}`.toUpperCase();
const roomTypeName = `Test Type ${runId}`;
const roomNumber = `T${runId.slice(-8)}`;
const secondaryRoomNumber = `S${runId.slice(-8)}`;
const guest = await prisma.guest.findFirst({ select: { id: true } });

if (!guest) {
  throw new Error("Tamu seed tidak ditemukan. Jalankan seed terlebih dahulu.");
}

let roomTypeId: string | undefined;
let roomId: string | undefined;
let secondaryRoomId: string | undefined;
let reservationId: string | undefined;

async function cleanup() {
  if (roomId) {
    await prisma.reservation.deleteMany({ where: { roomId } }).catch(() => {});
  }
  if (secondaryRoomId) {
    await prisma.reservation
      .deleteMany({ where: { roomId: secondaryRoomId } })
      .catch(() => {});
  }

  if (reservationId) {
    await prisma.activityLog
      .deleteMany({
        where: { entity: "reservation", entityId: reservationId },
      })
      .catch(() => {});
  }

  const testEntityIds = [roomId, secondaryRoomId, roomTypeId].filter(
    (id): id is string => Boolean(id),
  );
  if (testEntityIds.length > 0) {
    await prisma.activityLog
      .deleteMany({ where: { entityId: { in: testEntityIds } } })
      .catch(() => {});
  }

  if (roomId) {
    await prisma.room.deleteMany({ where: { id: roomId } }).catch(() => {});
  }
  if (secondaryRoomId) {
    await prisma.room
      .deleteMany({ where: { id: secondaryRoomId } })
      .catch(() => {});
  }
  if (roomTypeId) {
    await prisma.roomType
      .deleteMany({ where: { id: roomTypeId } })
      .catch(() => {});
  }
}

async function main() {
  console.log(`[room-test] Menguji API di ${baseUrl}`);

  const adminLogin = await login(adminEmail, adminPassword);
  const receptionistLogin = await login(
    receptionistEmail,
    receptionistPassword,
  );

  assert.equal(adminLogin.status, 200, "Login Admin gagal.");
  assert.equal(receptionistLogin.status, 200, "Login Resepsionis gagal.");
  assert.ok(adminLogin.cookie, "Cookie Admin tidak tersedia.");
  assert.ok(receptionistLogin.cookie, "Cookie Resepsionis tidak tersedia.");

  const unauthenticatedList = await request("/api/rooms");
  record("GET /api/rooms tanpa token ditolak (401)", () => {
    assert.equal(unauthenticatedList.status, 401);
    assert.equal(unauthenticatedList.body.success, false);
  });

  const receptionistCreate = await request("/api/rooms", {
    method: "POST",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify({}),
  });
  record("Resepsionis tidak dapat menambahkan kamar (403)", () => {
    assert.equal(receptionistCreate.status, 403);
    assert.equal(receptionistCreate.body.success, false);
  });

  // 1. Admin menambahkan tipe kamar.
  const createType = await request<RoomTypePayload>("/api/room-types", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify(roomTypePayload()),
  });
  record("Admin berhasil menambahkan tipe kamar", () => {
    assert.equal(createType.status, 201);
    assert.equal(createType.body.success, true);
    assert.equal(createType.body.data?.name, roomTypeName);
    assert.equal(Number(createType.body.data?.price), 275_000);
    assert.ok(createType.body.data?.id);
  });
  roomTypeId = createType.body.data?.id;

  if (!roomTypeId) {
    throw new Error("Tipe kamar uji tidak berhasil dibuat.");
  }

  const typeDetail = await request<RoomTypePayload>(
    `/api/room-types/${roomTypeId}`,
    { cookie: receptionistLogin.cookie },
  );
  record("Resepsionis dapat melihat detail tipe kamar", () => {
    assert.equal(typeDetail.status, 200);
    assert.equal(typeDetail.body.data?.name, roomTypeName);
  });

  // 2. Admin menambahkan kamar.
  const createRoom = await request<RoomPayload>("/api/rooms", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify(roomPayload(roomNumber, roomTypeId)),
  });
  record("Admin berhasil menambahkan kamar", () => {
    assert.equal(createRoom.status, 201);
    assert.equal(createRoom.body.success, true);
    assert.equal(createRoom.body.data?.roomNumber, roomNumber);
    assert.equal(createRoom.body.data?.roomType.name, roomTypeName);
    assert.equal(createRoom.body.data?.status, "AVAILABLE");
  });
  roomId = createRoom.body.data?.id;

  if (!roomId) {
    throw new Error("Kamar uji tidak berhasil dibuat.");
  }

  const createRoomLogCount = await prisma.activityLog.count({
    where: { entity: "room", entityId: roomId, action: "CREATE_ROOM" },
  });
  record("Pembuatan kamar tercatat di activity_logs", () => {
    assert.equal(createRoomLogCount, 1);
  });

  const invalidCreate = await request("/api/rooms", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify({}),
  });
  record("POST kamar tanpa field wajib ditolak (422)", () => {
    assert.equal(invalidCreate.status, 422);
    assert.equal(invalidCreate.body.success, false);
  });

  const missingRoom = await request("/api/rooms/id-tidak-ada", {
    cookie: adminLogin.cookie,
  });
  record("GET detail kamar yang tidak ada menghasilkan 404", () => {
    assert.equal(missingRoom.status, 404);
    assert.equal(missingRoom.body.success, false);
  });

  const receptionistUpdate = await request(`/api/rooms/${roomId}`, {
    method: "PUT",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify({}),
  });
  record("Resepsionis tidak dapat mengubah kamar (403)", () => {
    assert.equal(receptionistUpdate.status, 403);
    assert.equal(receptionistUpdate.body.success, false);
  });

  const receptionistStatus = await request(`/api/rooms/${roomId}/status`, {
    method: "PATCH",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify({ status: "AVAILABLE" }),
  });
  record("Resepsionis tidak dapat mengubah status kamar (403)", () => {
    assert.equal(receptionistStatus.status, 403);
    assert.equal(receptionistStatus.body.success, false);
  });

  // 10. Data benar-benar tersimpan di PostgreSQL.
  const storedRoom = await prisma.room.findUnique({
    where: { id: roomId },
    include: { roomType: true },
  });
  record("Data kamar dan tipe kamar tersimpan di PostgreSQL", () => {
    assert.ok(storedRoom);
    assert.equal(storedRoom.roomNumber, roomNumber);
    assert.equal(storedRoom.floor, 9);
    assert.equal(storedRoom.roomType.name, roomTypeName);
    assert.equal(Number(storedRoom.roomType.price), 275_000);
  });

  // 5. Nomor kamar duplikat ditolak.
  const duplicateRoom = await request("/api/rooms", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify(roomPayload(roomNumber, roomTypeId)),
  });
  record("Nomor kamar duplikat ditolak (409)", () => {
    assert.equal(duplicateRoom.status, 409);
    assert.equal(duplicateRoom.body.success, false);
  });

  // 3. Admin mengedit kamar.
  const updateRoom = await request<RoomPayload>(`/api/rooms/${roomId}`, {
    method: "PUT",
    cookie: adminLogin.cookie,
    body: JSON.stringify(
      roomPayload(roomNumber, roomTypeId, {
        floor: 10,
        description: "Deskripsi kamar setelah diedit.",
      }),
    ),
  });
  record("Admin berhasil mengedit kamar", () => {
    assert.equal(updateRoom.status, 200);
    assert.equal(updateRoom.body.data?.floor, 10);
    assert.equal(
      updateRoom.body.data?.description,
      "Deskripsi kamar setelah diedit.",
    );
  });

  const storedUpdatedRoom = await prisma.room.findUnique({
    where: { id: roomId },
    select: { floor: true, description: true },
  });
  record("Perubahan kamar tersimpan di PostgreSQL", () => {
    assert.equal(storedUpdatedRoom?.floor, 10);
    assert.equal(
      storedUpdatedRoom?.description,
      "Deskripsi kamar setelah diedit.",
    );
  });

  const updateRoomLogCount = await prisma.activityLog.count({
    where: { entity: "room", entityId: roomId, action: "UPDATE_ROOM" },
  });
  record("Perubahan kamar tercatat di activity_logs", () => {
    assert.equal(updateRoomLogCount, 1);
  });

  const otherRoom = await prisma.room.findFirst({
    where: { id: { not: roomId } },
    select: { roomNumber: true },
  });

  if (otherRoom) {
    const duplicateUpdate = await request(`/api/rooms/${roomId}`, {
      method: "PUT",
      cookie: adminLogin.cookie,
      body: JSON.stringify(
        roomPayload(otherRoom.roomNumber, roomTypeId, {
          floor: 10,
          description: "Deskripsi kamar setelah diedit.",
        }),
      ),
    });
    record("Nomor kamar duplikat saat PUT ditolak (409)", () => {
      assert.equal(duplicateUpdate.status, 409);
      assert.equal(duplicateUpdate.body.success, false);
    });
  }

  // 4. Admin mengubah status kamar.
  const setMaintenance = await request<RoomPayload>(
    `/api/rooms/${roomId}/status`,
    {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: JSON.stringify({ status: "MAINTENANCE" }),
    },
  );
  record("Admin berhasil mengubah status kamar", () => {
    assert.equal(setMaintenance.status, 200);
    assert.equal(setMaintenance.body.data?.status, "MAINTENANCE");
  });

  const storedMaintenance = await prisma.room.findUnique({
    where: { id: roomId },
    select: { status: true },
  });
  record("Status kamar tersimpan di PostgreSQL", () => {
    assert.equal(storedMaintenance?.status, "MAINTENANCE");
  });

  const statusRoomLogCount = await prisma.activityLog.count({
    where: { entity: "room", entityId: roomId, action: "UPDATE_ROOM_STATUS" },
  });
  record("Perubahan status kamar tercatat di activity_logs", () => {
    assert.equal(statusRoomLogCount, 1);
  });

  const invalidStatus = await request(`/api/rooms/${roomId}/status`, {
    method: "PATCH",
    cookie: adminLogin.cookie,
    body: JSON.stringify({ status: "STATUS_TIDAK_VALID" }),
  });
  record("Status kamar tidak valid ditolak (422)", () => {
    assert.equal(invalidStatus.status, 422);
    assert.equal(invalidStatus.body.success, false);
  });

  const blockedReservation = await request(
    "/api/v1/reservations",
    {
      method: "POST",
      cookie: receptionistLogin.cookie,
      body: JSON.stringify({
        guestId: guest.id,
        roomId,
        checkInDate: "2031-02-10",
        checkOutDate: "2031-02-12",
        numberOfGuests: 2,
        discount: 0,
        tax: 0,
      }),
    },
  );
  record("Kamar MAINTENANCE tidak dapat dipakai untuk reservasi (400)", () => {
    assert.equal(blockedReservation.status, 400);
    assert.match(blockedReservation.body.message, /perawatan/i);
  });

  const setAvailable = await request<RoomPayload>(
    `/api/rooms/${roomId}/status`,
    {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: JSON.stringify({ status: "AVAILABLE" }),
    },
  );
  record("Admin dapat mengembalikan status kamar ke AVAILABLE", () => {
    assert.equal(setAvailable.status, 200);
    assert.equal(setAvailable.body.data?.status, "AVAILABLE");
  });

  // 6. Harga negatif ditolak.
  const negativePrice = await request(`/api/room-types/${roomTypeId}`, {
    method: "PUT",
    cookie: adminLogin.cookie,
    body: JSON.stringify(roomTypePayload({ price: -1 })),
  });
  record("Harga negatif ditolak (422)", () => {
    assert.equal(negativePrice.status, 422);
    assert.equal(negativePrice.body.success, false);
  });

  // 7. Resepsionis tidak dapat mengubah harga kamar.
  const receptionistUpdateType = await request(
    `/api/room-types/${roomTypeId}`,
    {
      method: "PUT",
      cookie: receptionistLogin.cookie,
      body: JSON.stringify(roomTypePayload({ price: 999_000 })),
    },
  );
  record("Resepsionis tidak dapat mengubah harga tipe kamar (403)", () => {
    assert.equal(receptionistUpdateType.status, 403);
    assert.equal(receptionistUpdateType.body.success, false);
  });

  // 8. Resepsionis tidak dapat menghapus kamar.
  const receptionistDelete = await request(`/api/rooms/${roomId}`, {
    method: "DELETE",
    cookie: receptionistLogin.cookie,
  });
  record("Resepsionis tidak dapat menghapus kamar (403)", () => {
    assert.equal(receptionistDelete.status, 403);
    assert.equal(receptionistDelete.body.success, false);
  });

  // Reservasi aktif untuk menguji larangan hard delete.
  const createReservation = await request<ReservationPayload>(
    "/api/v1/reservations",
    {
      method: "POST",
      cookie: receptionistLogin.cookie,
      body: JSON.stringify({
        guestId: guest.id,
        roomId,
        checkInDate: "2031-03-10",
        checkOutDate: "2031-03-12",
        numberOfGuests: 2,
        discount: 0,
        tax: 0,
      }),
    },
  );
  record("Reservasi pada kamar AVAILABLE berhasil dibuat", () => {
    assert.equal(createReservation.status, 201);
    assert.ok(createReservation.body.data?.id);
  });
  reservationId = createReservation.body.data?.id;

  if (!reservationId) {
    throw new Error("Reservasi uji tidak berhasil dibuat.");
  }

  // 9. Kamar dengan riwayat reservasi tidak dapat dihapus permanen.
  const deleteWithHistory = await request(`/api/rooms/${roomId}`, {
    method: "DELETE",
    cookie: adminLogin.cookie,
  });
  record("Kamar dengan riwayat reservasi tidak dapat dihapus permanen (409)", () => {
    assert.equal(deleteWithHistory.status, 409);
    assert.match(deleteWithHistory.body.message, /riwayat reservasi/i);
  });

  const storedRoomCount = await prisma.room.count({ where: { id: roomId } });
  record("Kamar dengan riwayat reservasi tetap ada di database", () => {
    assert.equal(storedRoomCount, 1);
  });

  const failedDeleteLogCount = await prisma.activityLog.count({
    where: { entity: "room", entityId: roomId, action: "DELETE_ROOM" },
  });
  record("Penghapusan yang gagal tidak menulis activity_logs", () => {
    assert.equal(failedDeleteLogCount, 0);
  });

  // Kamar tanpa riwayat tetap bisa dihapus permanen.
  const createSecondaryRoom = await request<RoomPayload>("/api/rooms", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify(roomPayload(secondaryRoomNumber, roomTypeId)),
  });
  secondaryRoomId = createSecondaryRoom.body.data?.id;
  assert.ok(secondaryRoomId, "Kamar sekunder gagal dibuat.");

  const deleteSecondaryRoom = await request(`/api/rooms/${secondaryRoomId}`, {
    method: "DELETE",
    cookie: adminLogin.cookie,
  });
  record("Admin dapat menghapus kamar tanpa riwayat reservasi", () => {
    assert.equal(createSecondaryRoom.status, 201);
    assert.equal(deleteSecondaryRoom.status, 200);
  });

  const deleteRoomLogCount = await prisma.activityLog.count({
    where: {
      entity: "room",
      entityId: secondaryRoomId,
      action: "DELETE_ROOM",
    },
  });
  record("Penghapusan kamar tercatat di activity_logs", () => {
    assert.equal(deleteRoomLogCount, 1);
  });

  // Filter, pencarian, dan pagination.
  const filteredRooms = await request<RoomPayload[]>(
    `/api/rooms?q=${encodeURIComponent(roomNumber)}&roomTypeId=${roomTypeId}&floor=10&status=AVAILABLE&page=1&pageSize=5`,
    { cookie: receptionistLogin.cookie },
  );
  record("Pencarian dan filter kamar berjalan untuk Resepsionis", () => {
    assert.equal(filteredRooms.status, 200);
    assert.equal(filteredRooms.body.success, true);
    assert.ok(
      filteredRooms.body.data?.some((room) => room.id === roomId),
      "Kamar uji harus muncul pada hasil filter.",
    );
    assert.equal(filteredRooms.body.meta?.page, 1);
    assert.equal(filteredRooms.body.meta?.pageSize, 5);
    assert.ok(
      typeof filteredRooms.body.meta?.stats === "object",
      "Statistik kamar wajib tersedia.",
    );
  });

  const caseInsensitiveSearch = await request<RoomPayload[]>(
    `/api/rooms?q=${encodeURIComponent(roomNumber.toLowerCase())}&page=1&pageSize=5`,
    { cookie: receptionistLogin.cookie },
  );
  record("Pencarian nomor kamar tidak membedakan kapitalisasi", () => {
    assert.equal(caseInsensitiveSearch.status, 200);
    assert.ok(
      caseInsensitiveSearch.body.data?.some((room) => room.id === roomId),
      "Kamar uji harus ditemukan dengan kata kunci huruf kecil.",
    );
  });

  const roomTypeFilter = await request<RoomTypePayload[]>(
    `/api/room-types?q=${encodeURIComponent(roomTypeName)}`,
    { cookie: receptionistLogin.cookie },
  );
  record("Pencarian tipe kamar berjalan", () => {
    assert.equal(roomTypeFilter.status, 200);
    assert.equal(roomTypeFilter.body.data?.length, 1);
    assert.equal(roomTypeFilter.body.data?.[0]?.id, roomTypeId);
  });

  const v1Rooms = await request<RoomPayload[]>(
    `/api/v1/rooms?page=1&pageSize=3`,
    { cookie: receptionistLogin.cookie },
  );
  record("Endpoint /api/v1/rooms tersedia dengan pagination", () => {
    assert.equal(v1Rooms.status, 200);
    assert.ok(Array.isArray(v1Rooms.body.data));
    assert.equal(v1Rooms.body.meta?.page, 1);
    assert.equal(v1Rooms.body.meta?.pageSize, 3);
  });

  // Deaktivasi tipe kamar dan larangan memakai tipe nonaktif untuk kamar baru.
  const deactivateType = await request<RoomTypePayload>(
    `/api/room-types/${roomTypeId}/status`,
    {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: JSON.stringify({ isActive: false }),
    },
  );
  record("Admin dapat menonaktifkan tipe kamar", () => {
    assert.equal(deactivateType.status, 200);
    assert.equal(deactivateType.body.data?.isActive, false);
  });

  const createWithInactiveType = await request("/api/rooms", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify(roomPayload(`X${runId.slice(-8)}`, roomTypeId)),
  });
  record("Kamar baru tidak dapat memakai tipe kamar nonaktif (400)", () => {
    assert.equal(createWithInactiveType.status, 400);
  });

  console.log(`[room-test] Selesai: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    console.error(`[room-test] Gagal: ${failures.join("; ")}`);
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (error) {
  console.error(
    "[room-test] Error tak terduga:",
    error instanceof Error ? error.message : String(error),
  );
  process.exitCode = 1;
} finally {
  await cleanup();
  await prisma.$disconnect();
}
