import assert from "node:assert/strict";

import { hash } from "bcryptjs";
import jwt from "jsonwebtoken";

import { prisma } from "../src/lib/prisma.js";

/**
 * Smoke test autentikasi dan otorisasi.
 * Jalankan backend pada PORT terpisah, lalu:
 *   npm run test:auth --workspace backend
 *
 * Script ini tidak mencetak password, hash, token, atau secret. Akun sementara
 * untuk kasus akun nonaktif selalu dihapus pada blok finally.
 */

const baseUrl = process.env.AUTH_TEST_BASE_URL ?? "http://localhost:4000";
const adminEmail = "admin@pohoninn.local";
const receptionistEmail = "resepsionis@pohoninn.local";
const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const receptionistPassword = process.env.SEED_RECEPTIONIST_PASSWORD;

if (!adminPassword || !receptionistPassword) {
  throw new Error(
    "SEED_ADMIN_PASSWORD dan SEED_RECEPTIONIST_PASSWORD wajib tersedia untuk smoke test.",
  );
}

if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET wajib tersedia untuk smoke test.");
}

interface AuthUserPayload {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "RECEPTIONIST";
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ApiBody {
  success: boolean;
  message?: string;
  data?: unknown;
  errors?: unknown;
}

interface LoginResult {
  status: number;
  body: ApiBody;
  cookie: string | null;
  setCookie: string | null;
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

function roleOf(body: ApiBody): string | undefined {
  const data = body.data as Partial<AuthUserPayload> | undefined;
  return data?.role;
}

function userOf(body: ApiBody): AuthUserPayload {
  assert.ok(body.data && typeof body.data === "object", "data user wajib ada");
  return body.data as AuthUserPayload;
}

function assertSafeUserPayload(body: ApiBody) {
  const serialized = JSON.stringify(body);
  assert.equal(serialized.includes('"password"'), false, "password tidak boleh dikirim");
  assert.equal(serialized.includes('"passwordHash"'), false, "hash tidak boleh dikirim");
  assert.equal(serialized.includes('"token"'), false, "token tidak boleh dikirim");
}

async function login(email: string, password: string): Promise<LoginResult> {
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
    setCookie,
    cookie: setCookie ? setCookie.split(";")[0] ?? null : null,
  };
}

async function request(
  path: string,
  init: RequestInit & { cookie?: string | null } = {},
) {
  const { cookie, ...rest } = init;
  const headers = new Headers(rest.headers);
  headers.set("Accept", "application/json");

  if (cookie) {
    headers.set("Cookie", cookie);
  }

  const response = await fetch(`${baseUrl}${path}`, { ...rest, headers });
  const body = (await response.json()) as ApiBody;

  return { status: response.status, body };
}

async function main() {
  console.log(`[auth-test] Menguji API di ${baseUrl}`);

  // 1. Login Admin berhasil
  const adminLogin = await login(adminEmail, adminPassword);
  record("Login Admin berhasil", () => {
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.body.success, true);
    assert.equal(roleOf(adminLogin.body), "ADMIN");
    assert.equal(userOf(adminLogin.body).email, adminEmail);
    assert.ok(adminLogin.cookie, "cookie sesi wajib dikirim");
    assertSafeUserPayload(adminLogin.body);
  });

  // Cookie harus HttpOnly dan SameSite agar tidak dapat dibaca JavaScript.
  record("Cookie sesi Admin bersifat HttpOnly dan SameSite=Lax", () => {
    const setCookie = adminLogin.setCookie?.toLowerCase() ?? "";
    assert.ok(setCookie.includes("httponly"), "HttpOnly wajib aktif");
    assert.ok(setCookie.includes("samesite=lax"), "SameSite=Lax wajib aktif");
  });

  // 2. Login Resepsionis berhasil
  const receptionistLogin = await login(
    receptionistEmail,
    receptionistPassword,
  );
  record("Login Resepsionis berhasil", () => {
    assert.equal(receptionistLogin.status, 200);
    assert.equal(receptionistLogin.body.success, true);
    assert.equal(roleOf(receptionistLogin.body), "RECEPTIONIST");
    assert.equal(userOf(receptionistLogin.body).email, receptionistEmail);
    assertSafeUserPayload(receptionistLogin.body);
  });

  // Email dicari tanpa membedakan huruf besar/kecil.
  const mixedCaseLogin = await login(adminEmail.toUpperCase(), adminPassword);
  record("Login Admin dengan email huruf besar tetap berhasil (200)", () => {
    assert.equal(mixedCaseLogin.status, 200);
    assert.equal(mixedCaseLogin.body.success, true);
    assert.equal(userOf(mixedCaseLogin.body).email, adminEmail);
    assert.ok(mixedCaseLogin.cookie, "cookie sesi wajib dikirim");
  });

  // 3. Password salah ditolak
  const wrongPassword = await login(adminEmail, "PasswordYangSalah#123");
  record("Password salah ditolak (401)", () => {
    assert.equal(wrongPassword.status, 401);
    assert.equal(wrongPassword.body.success, false);
    assert.ok(wrongPassword.body.message);
    assert.equal(wrongPassword.cookie, null);
  });

  // 4. Email tidak terdaftar ditolak
  const unknownEmail = await login(
    `tidak-terdaftar-${Date.now()}@pohoninn.local`,
    adminPassword,
  );
  record("Email tidak terdaftar ditolak (401)", () => {
    assert.equal(unknownEmail.status, 401);
    assert.equal(unknownEmail.body.success, false);
    assert.equal(unknownEmail.cookie, null);
  });

  // 5. Akun tidak aktif ditolak
  const inactiveEmail = `inactive-${Date.now()}@pohoninn.local`;
  const inactivePassword = "TestInactive#12345";
  const inactiveUser = await prisma.user.create({
    data: {
      name: "Akun Uji Nonaktif",
      email: inactiveEmail,
      password: await hash(inactivePassword, 12),
      role: "RECEPTIONIST",
      isActive: false,
    },
  });

  try {
    const inactiveLogin = await login(inactiveEmail, inactivePassword);
    record("Akun tidak aktif ditolak (403)", () => {
      assert.equal(inactiveLogin.status, 403);
      assert.equal(inactiveLogin.body.success, false);
      assert.match(
        inactiveLogin.body.message ?? "",
        /tidak aktif/i,
        "pesan akun tidak aktif wajib jelas",
      );
      assert.equal(inactiveLogin.cookie, null);
    });
  } finally {
    await prisma.user.delete({ where: { id: inactiveUser.id } });
  }

  // 6. Token tidak valid ditolak
  const invalidToken = await request("/api/auth/me", {
    headers: { Authorization: "Bearer token.tidak.valid" },
  });
  record("Token tidak valid ditolak (401)", () => {
    assert.equal(invalidToken.status, 401);
    assert.equal(invalidToken.body.success, false);
  });

  // Token kedaluwarsa juga harus ditolak
  const expiredToken = jwt.sign(
    { role: "ADMIN", type: "access" },
    process.env.JWT_SECRET as string,
    {
      subject: userOf(adminLogin.body).id,
      issuer: "pohon-inn-api",
      audience: "pohon-inn-client",
      expiresIn: -1,
      algorithm: "HS256",
    },
  );
  const expiredResponse = await request("/api/auth/me", {
    headers: { Authorization: `Bearer ${expiredToken}` },
  });
  record("Token kedaluwarsa ditolak (401)", () => {
    assert.equal(expiredResponse.status, 401);
    assert.equal(expiredResponse.body.success, false);
  });

  // Tanpa token juga harus ditolak
  const noToken = await request("/api/auth/me");
  record("Endpoint profil tanpa token ditolak (401)", () => {
    assert.equal(noToken.status, 401);
    assert.equal(noToken.body.success, false);
  });

  // Endpoint bisnis reservasi ikut dilindungi autentikasi
  const reservationNoToken = await request("/api/v1/reservations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  record("Endpoint reservasi tanpa token ditolak (401)", () => {
    assert.equal(reservationNoToken.status, 401);
    assert.equal(reservationNoToken.body.success, false);
  });

  const reservationInvalidBody = await request("/api/v1/reservations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cookie: receptionistLogin.cookie,
    body: JSON.stringify({}),
  });
  record("Resepsionis lolos otorisasi reservasi, validasi tetap berjalan (422)", () => {
    assert.equal(reservationInvalidBody.status, 422);
    assert.equal(reservationInvalidBody.body.success, false);
  });

  // 7. Endpoint Admin tidak bisa diakses Resepsionis
  const forbiddenAdmin = await request("/api/v1/admin/users", {
    cookie: receptionistLogin.cookie,
  });
  record("Resepsionis ditolak pada endpoint Admin (403)", () => {
    assert.equal(forbiddenAdmin.status, 403);
    assert.equal(forbiddenAdmin.body.success, false);
  });

  // ADMIN boleh mengakses endpoint Admin dan data aman
  const adminUsers = await request("/api/v1/admin/users", {
    cookie: adminLogin.cookie,
  });
  record("Admin dapat mengakses endpoint Admin (200)", () => {
    assert.equal(adminUsers.status, 200);
    assert.equal(adminUsers.body.success, true);
    assert.ok(Array.isArray(adminUsers.body.data));
    assert.ok((adminUsers.body.data as unknown[]).length >= 2);
    assertSafeUserPayload(adminUsers.body);
  });

  // 8. Profil pengguna berhasil ditampilkan
  const adminProfile = await request("/api/auth/me", {
    cookie: adminLogin.cookie,
  });
  record("Profil Admin berhasil diambil dari cookie (200)", () => {
    assert.equal(adminProfile.status, 200);
    const profile = userOf(adminProfile.body);
    assert.equal(profile.email, adminEmail);
    assert.equal(profile.role, "ADMIN");
    assert.equal(profile.isActive, true);
    assertSafeUserPayload(adminProfile.body);
  });

  // Profil lewat versi /api/v1 dan cookie Resepsionis
  const receptionistProfile = await request("/api/v1/auth/me", {
    cookie: receptionistLogin.cookie,
  });
  record("Profil Resepsionis berhasil diambil dari /api/v1 (200)", () => {
    assert.equal(receptionistProfile.status, 200);
    assert.equal(userOf(receptionistProfile.body).role, "RECEPTIONIST");
    assertSafeUserPayload(receptionistProfile.body);
  });

  // Validasi input login
  const invalidPayload = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "bukan-email", password: "" }),
  });
  record("Validasi input login gagal ditolak (422)", () => {
    assert.equal(invalidPayload.status, 422);
    assert.equal(invalidPayload.body.success, false);
    assert.ok(Array.isArray(invalidPayload.body.errors));
  });

  // Logout menghapus cookie sesi
  const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: adminLogin.cookie ?? "",
    },
  });
  const logoutSetCookie = logoutResponse.headers.get("set-cookie")?.toLowerCase();
  const logoutBody = (await logoutResponse.json()) as ApiBody;
  record("Logout berhasil dan cookie sesi dibersihkan", () => {
    assert.equal(logoutResponse.status, 200);
    assert.equal(logoutBody.success, true);
    assert.ok(logoutSetCookie, "Set-Cookie penghapusan wajib ada");
    assert.match(
      logoutSetCookie,
      /max-age=0|expires=thu, 01 jan 1970/,
      "cookie wajib kedaluwarsa",
    );
  });

  console.log(`[auth-test] Selesai: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    console.error(`[auth-test] Gagal: ${failures.join("; ")}`);
    process.exitCode = 1;
  }
}

main()
  .catch((error: unknown) => {
    console.error("[auth-test] Error tak terduga:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
