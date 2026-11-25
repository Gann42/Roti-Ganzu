import assert from "node:assert/strict";

import { prisma } from "../src/lib/prisma.js";

/**
 * Smoke test manajemen tipe kamar.
 * Backend harus berjalan. Script tidak mencetak password, token, atau hash.
 *
 * Data uji dibuat dengan awalan unik lalu dihapus kembali. Tipe kamar seed
 * hanya dibaca dan tidak diubah.
 */

const baseUrl =
  process.env.ROOM_TYPE_TEST_BASE_URL ??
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

interface RoomTypePayload {
  id: string;
  name: string;
  description: string | null;
  capacity: number;
  size: number;
  facilities: string[];
  price: string;
  image: string | null;
  isActive: boolean;
  _count: { rooms: number };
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
const roomTypeName = `Test Type ${runId}`;
const updatedRoomTypeName = `Test Type Updated ${runId}`;
const tempRoomNumber = `TR${runId.slice(-8)}`;

function roomTypePayload(overrides: Record<string, unknown> = {}) {
  return {
    name: roomTypeName,
    description: "Tipe kamar sementara untuk smoke test.",
    capacity: 2,
    size: 26,
    facilities: ["AC", "WiFi"],
    price: 275_000,
    image: null,
    ...overrides,
  };
}

const seededRoomTypes = await prisma.roomType.findMany({
  where: { name: { in: ["Superior", "Deluxe", "Executive"] } },
  select: { id: true, name: true, price: true },
});
const seededByName = new Map(
  seededRoomTypes.map((roomType) => [roomType.name, roomType]),
);
const superior = seededByName.get("Superior");
const deluxe = seededByName.get("Deluxe");
const executive = seededByName.get("Executive");

let roomTypeId: string | undefined;
let tempRoomId: string | undefined;

async function cleanup() {
  const testEntityIds = [tempRoomId, roomTypeId].filter(
    (id): id is string => Boolean(id),
  );
  if (testEntityIds.length > 0) {
    await prisma.activityLog
      .deleteMany({ where: { entityId: { in: testEntityIds } } })
      .catch(() => {});
  }

  if (tempRoomId) {
    await prisma.room.deleteMany({ where: { id: tempRoomId } }).catch(() => {});
  }

  if (roomTypeId) {
    await prisma.roomType
      .deleteMany({ where: { id: roomTypeId } })
      .catch(() => {});
  }
}

async function main() {
  console.log(`[room-type-test] Menguji API di ${baseUrl}`);

  const adminLogin = await login(adminEmail, adminPassword);
  const receptionistLogin = await login(
    receptionistEmail,
    receptionistPassword,
  );

  assert.equal(adminLogin.status, 200, "Login Admin gagal.");
  assert.equal(receptionistLogin.status, 200, "Login Resepsionis gagal.");
  assert.ok(adminLogin.cookie, "Cookie Admin tidak tersedia.");
  assert.ok(receptionistLogin.cookie, "Cookie Resepsionis tidak tersedia.");

  const unauthenticatedList = await request("/api/room-types");
  record("GET /api/room-types tanpa token ditolak (401)", () => {
    assert.equal(unauthenticatedList.status, 401);
    assert.equal(unauthenticatedList.body.success, false);
  });

  record("Data awal Superior, Deluxe, dan Executive tersedia", () => {
    assert.ok(superior, "Tipe Superior tidak ditemukan.");
    assert.ok(deluxe, "Tipe Deluxe tidak ditemukan.");
    assert.ok(executive, "Tipe Executive tidak ditemukan.");
    assert.equal(Number(superior.price), 350_000);
    assert.equal(Number(deluxe.price), 550_000);
    assert.equal(Number(executive.price), 850_000);
  });

  if (!superior || !deluxe || !executive) {
    throw new Error(
      "Data awal tipe kamar tidak lengkap. Jalankan seed terlebih dahulu.",
    );
  }

  const paginatedList = await request<RoomTypePayload[]>(
    "/api/room-types?page=1&pageSize=2",
    { cookie: receptionistLogin.cookie },
  );
  record("Resepsionis dapat melihat daftar tipe kamar dengan pagination", () => {
    assert.equal(paginatedList.status, 200);
    assert.equal(paginatedList.body.success, true);
    assert.ok(Array.isArray(paginatedList.body.data));
    assert.ok((paginatedList.body.data?.length ?? 0) <= 2);
    assert.equal(paginatedList.body.meta?.page, 1);
    assert.equal(paginatedList.body.meta?.pageSize, 2);
    assert.ok(Number(paginatedList.body.meta?.total) >= 3);
    assert.ok(Number(paginatedList.body.meta?.totalPages) >= 2);
  });

  const invalidPage = await request("/api/room-types?page=0", {
    cookie: receptionistLogin.cookie,
  });
  record("Pagination dengan halaman tidak valid ditolak (422)", () => {
    assert.equal(invalidPage.status, 422);
    assert.equal(invalidPage.body.success, false);
  });

  const v1List = await request<RoomTypePayload[]>(
    "/api/v1/room-types?page=1&pageSize=2",
    { cookie: receptionistLogin.cookie },
  );
  record("Alias /api/v1/room-types mendukung pagination", () => {
    assert.equal(v1List.status, 200);
    assert.ok(Array.isArray(v1List.body.data));
    assert.equal(v1List.body.meta?.page, 1);
    assert.equal(v1List.body.meta?.pageSize, 2);
  });

  const searchResult = await request<RoomTypePayload[]>(
    "/api/room-types?q=deluxe",
    { cookie: receptionistLogin.cookie },
  );
  record("Pencarian tipe kamar tidak membedakan kapitalisasi", () => {
    assert.equal(searchResult.status, 200);
    assert.ok(
      searchResult.body.data?.some((roomType) => roomType.name === "Deluxe"),
      "Tipe Deluxe harus muncul pada hasil pencarian.",
    );
  });

  const activeFilter = await request<RoomTypePayload[]>(
    "/api/room-types?isActive=true&page=1&pageSize=10",
    { cookie: receptionistLogin.cookie },
  );
  record("Filter tipe kamar aktif berjalan", () => {
    assert.equal(activeFilter.status, 200);
    assert.ok(
      activeFilter.body.data?.every((roomType) => roomType.isActive),
      "Semua hasil filter harus aktif.",
    );
  });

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
    assert.equal(createType.body.data?._count.rooms, 0);
  });
  roomTypeId = createType.body.data?.id;

  if (!roomTypeId) {
    throw new Error("Tipe kamar uji tidak berhasil dibuat.");
  }

  const createLogCount = await prisma.activityLog.count({
    where: {
      entity: "room_type",
      entityId: roomTypeId,
      action: "CREATE_ROOM_TYPE",
    },
  });
  record("Pembuatan tipe kamar tercatat di activity_logs", () => {
    assert.equal(createLogCount, 1);
  });

  const duplicateName = await request("/api/room-types", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify(
      roomTypePayload({ name: `  ${roomTypeName.toLowerCase()}  ` }),
    ),
  });
  record("Nama tipe kamar duplikat tanpa membedakan kapitalisasi ditolak (409)", () => {
    assert.equal(duplicateName.status, 409);
    assert.equal(duplicateName.body.success, false);
  });

  const zeroPrice = await request("/api/room-types", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify(roomTypePayload({ name: `Zero ${runId}`, price: 0 })),
  });
  record("Harga tipe kamar 0 ditolak (422)", () => {
    assert.equal(zeroPrice.status, 422);
    assert.equal(zeroPrice.body.success, false);
  });

  const negativePrice = await request("/api/room-types", {
    method: "POST",
    cookie: adminLogin.cookie,
    body: JSON.stringify(
      roomTypePayload({ name: `Negative ${runId}`, price: -1 }),
    ),
  });
  record("Harga tipe kamar negatif ditolak (422)", () => {
    assert.equal(negativePrice.status, 422);
    assert.equal(negativePrice.body.success, false);
  });

  const detail = await request<RoomTypePayload>(
    `/api/room-types/${roomTypeId}`,
    { cookie: receptionistLogin.cookie },
  );
  record("Resepsionis dapat melihat detail tipe kamar", () => {
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data?.id, roomTypeId);
    assert.equal(detail.body.data?.name, roomTypeName);
  });

  const missingDetail = await request("/api/room-types/id-tidak-ada", {
    cookie: adminLogin.cookie,
  });
  record("GET detail tipe kamar yang tidak ada menghasilkan 404", () => {
    assert.equal(missingDetail.status, 404);
    assert.equal(missingDetail.body.success, false);
  });

  const receptionistCreate = await request("/api/room-types", {
    method: "POST",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify({}),
  });
  record("Resepsionis tidak dapat menambahkan tipe kamar (403)", () => {
    assert.equal(receptionistCreate.status, 403);
    assert.equal(receptionistCreate.body.success, false);
  });

  const receptionistUpdate = await request(`/api/room-types/${roomTypeId}`, {
    method: "PUT",
    cookie: receptionistLogin.cookie,
    body: JSON.stringify({}),
  });
  record("Resepsionis tidak dapat mengubah tipe kamar (403)", () => {
    assert.equal(receptionistUpdate.status, 403);
    assert.equal(receptionistUpdate.body.success, false);
  });

  const receptionistDelete = await request(`/api/room-types/${roomTypeId}`, {
    method: "DELETE",
    cookie: receptionistLogin.cookie,
  });
  record("Resepsionis tidak dapat menghapus tipe kamar (403)", () => {
    assert.equal(receptionistDelete.status, 403);
    assert.equal(receptionistDelete.body.success, false);
  });

  const receptionistStatus = await request(
    `/api/room-types/${roomTypeId}/status`,
    {
      method: "PATCH",
      cookie: receptionistLogin.cookie,
      body: JSON.stringify({ isActive: false }),
    },
  );
  record("Resepsionis tidak dapat mengubah status tipe kamar (403)", () => {
    assert.equal(receptionistStatus.status, 403);
    assert.equal(receptionistStatus.body.success, false);
  });

  const updateType = await request<RoomTypePayload>(
    `/api/room-types/${roomTypeId}`,
    {
      method: "PUT",
      cookie: adminLogin.cookie,
      body: JSON.stringify(
        roomTypePayload({
          name: updatedRoomTypeName,
          price: 325_000,
          capacity: 3,
          description: "Tipe kamar setelah diedit.",
        }),
      ),
    },
  );
  record("Admin berhasil mengubah tipe kamar", () => {
    assert.equal(updateType.status, 200);
    assert.equal(updateType.body.data?.name, updatedRoomTypeName);
    assert.equal(Number(updateType.body.data?.price), 325_000);
    assert.equal(updateType.body.data?.capacity, 3);
  });

  const storedType = await prisma.roomType.findUnique({
    where: { id: roomTypeId },
    select: { name: true, price: true, capacity: true },
  });
  record("Perubahan tipe kamar tersimpan di PostgreSQL", () => {
    assert.equal(storedType?.name, updatedRoomTypeName);
    assert.equal(Number(storedType?.price), 325_000);
    assert.equal(storedType?.capacity, 3);
  });

  const updateLogCount = await prisma.activityLog.count({
    where: {
      entity: "room_type",
      entityId: roomTypeId,
      action: "UPDATE_ROOM_TYPE",
    },
  });
  record("Perubahan tipe kamar tercatat di activity_logs", () => {
    assert.equal(updateLogCount, 1);
  });

  const zeroPriceUpdate = await request(`/api/room-types/${roomTypeId}`, {
    method: "PUT",
    cookie: adminLogin.cookie,
    body: JSON.stringify(roomTypePayload({ price: 0 })),
  });
  record("Harga tipe kamar 0 saat PUT ditolak (422)", () => {
    assert.equal(zeroPriceUpdate.status, 422);
    assert.equal(zeroPriceUpdate.body.success, false);
  });

  const duplicateUpdate = await request(`/api/room-types/${roomTypeId}`, {
    method: "PUT",
    cookie: adminLogin.cookie,
    body: JSON.stringify(roomTypePayload({ name: "Deluxe" })),
  });
  record("Nama tipe kamar duplikat saat PUT ditolak (409)", () => {
    assert.equal(duplicateUpdate.status, 409);
    assert.equal(duplicateUpdate.body.success, false);
  });

  const deactivate = await request<RoomTypePayload>(
    `/api/room-types/${roomTypeId}/status`,
    {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: JSON.stringify({ isActive: false }),
    },
  );
  record("Admin dapat menonaktifkan tipe kamar", () => {
    assert.equal(deactivate.status, 200);
    assert.equal(deactivate.body.data?.isActive, false);
  });

  const activate = await request<RoomTypePayload>(
    `/api/room-types/${roomTypeId}/status`,
    {
      method: "PATCH",
      cookie: adminLogin.cookie,
      body: JSON.stringify({ isActive: true }),
    },
  );
  record("Admin dapat mengaktifkan kembali tipe kamar", () => {
    assert.equal(activate.status, 200);
    assert.equal(activate.body.data?.isActive, true);
  });

  const statusLogs = await prisma.activityLog.groupBy({
    by: ["action"],
    where: {
      entity: "room_type",
      entityId: roomTypeId,
      action: { in: ["ACTIVATE_ROOM_TYPE", "DEACTIVATE_ROOM_TYPE"] },
    },
    _count: { _all: true },
  });
  record("Perubahan status tipe kamar tercatat di activity_logs", () => {
    const counts = new Map(
      statusLogs.map((entry) => [entry.action, entry._count._all]),
    );
    assert.equal(counts.get("DEACTIVATE_ROOM_TYPE"), 1);
    assert.equal(counts.get("ACTIVATE_ROOM_TYPE"), 1);
  });

  const deleteUsedSeed = await request(`/api/room-types/${superior.id}`, {
    method: "DELETE",
    cookie: adminLogin.cookie,
  });
  record("Tipe kamar seed yang dipakai kamar tidak dapat dihapus (409)", () => {
    assert.equal(deleteUsedSeed.status, 409);
    assert.equal(deleteUsedSeed.body.success, false);
    assert.match(deleteUsedSeed.body.message, /digunakan oleh/i);
  });

  const tempRoom = await prisma.room.create({
    data: {
      roomNumber: tempRoomNumber,
      roomTypeId,
      floor: 9,
      status: "AVAILABLE",
      description: "Kamar sementara untuk smoke test tipe kamar.",
    },
  });
  tempRoomId = tempRoom.id;

  const deleteUsedTemp = await request(`/api/room-types/${roomTypeId}`, {
    method: "DELETE",
    cookie: adminLogin.cookie,
  });
  record("Tipe kamar yang masih dipakai kamar tidak dapat dihapus (409)", () => {
    assert.equal(deleteUsedTemp.status, 409);
    assert.equal(deleteUsedTemp.body.success, false);
    assert.match(deleteUsedTemp.body.message, /digunakan oleh/i);
  });

  const stillExists = await prisma.roomType.count({ where: { id: roomTypeId } });
  record("Tipe kamar yang gagal dihapus tetap ada di database", () => {
    assert.equal(stillExists, 1);
  });

  await prisma.room.delete({ where: { id: tempRoom.id } });
  tempRoomId = undefined;

  const deleteUnused = await request<{ id: string; name: string }>(
    `/api/room-types/${roomTypeId}`,
    {
      method: "DELETE",
      cookie: adminLogin.cookie,
    },
  );
  record("Admin dapat menghapus tipe kamar tanpa kamar", () => {
    assert.equal(deleteUnused.status, 200);
    assert.equal(deleteUnused.body.success, true);
    assert.equal(deleteUnused.body.data?.id, roomTypeId);
    assert.equal(deleteUnused.body.data?.name, updatedRoomTypeName);
  });

  const deleteLogCount = await prisma.activityLog.count({
    where: {
      entity: "room_type",
      entityId: roomTypeId,
      action: "DELETE_ROOM_TYPE",
    },
  });
  record("Penghapusan tipe kamar tercatat di activity_logs", () => {
    assert.equal(deleteLogCount, 1);
  });

  const deletedDetail = await request(`/api/room-types/${roomTypeId}`, {
    cookie: adminLogin.cookie,
  });
  record("Tipe kamar yang sudah dihapus menghasilkan 404", () => {
    assert.equal(deletedDetail.status, 404);
    assert.equal(deletedDetail.body.success, false);
  });

  const deleteMissing = await request("/api/room-types/id-tidak-ada", {
    method: "DELETE",
    cookie: adminLogin.cookie,
  });
  record("DELETE tipe kamar yang tidak ada menghasilkan 404", () => {
    assert.equal(deleteMissing.status, 404);
    assert.equal(deleteMissing.body.success, false);
  });

  console.log(`[room-type-test] Selesai: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    console.error(`[room-type-test] Gagal: ${failures.join("; ")}`);
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (error) {
  console.error(
    "[room-type-test] Error tak terduga:",
    error instanceof Error ? error.message : String(error),
  );
  process.exitCode = 1;
} finally {
  await cleanup();
  await prisma.$disconnect();
}
