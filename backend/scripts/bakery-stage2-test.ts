import { assertTestBackendReady } from "./_bakery-test-env.js";

import assert from "node:assert/strict";

import jwt from "jsonwebtoken";

import "../src/config/env.js";
import { env } from "../src/config/env.js";
import { isBakeryDatabaseConfigured } from "../src/lib/bakery-prisma.js";
import { authorizeRole } from "../src/middlewares/authorize-role.js";
import { AUTH_COOKIE_NAME } from "../src/modules/auth/auth.cookies.js";
import {
  JWT_AUDIENCE,
  JWT_ISSUER,
  signAccessToken,
  verifyAccessToken,
} from "../src/modules/auth/auth.tokens.js";
import {
  createUserSchema,
  resetUserPasswordSchema,
  updateUserSchema,
  updateUserStatusSchema,
} from "../src/modules/users/user.schema.js";
import { ApiError } from "../src/utils/api-error.js";

/**
 * Smoke test Tahap 2 — Auth, RBAC (ADMIN & CASHIER), Rebranding GANZU BAKERY,
 * dan Manajemen Pengguna (tanpa menyentuh/memodifikasi database Hotel lama).
 */

const baseUrl =
  process.env.BAKERY_TEST_BASE_URL ??
  process.env.AUTH_TEST_BASE_URL ??
  "http://localhost:4000";

const adminEmail = isBakeryDatabaseConfigured()
  ? "admin@ganzubakery.local"
  : "admin@pohoninn.local";
const cashierEmail = isBakeryDatabaseConfigured()
  ? "kasir@ganzubakery.local"
  : "resepsionis@pohoninn.local";
const adminPassword = isBakeryDatabaseConfigured()
  ? (process.env.BAKERY_SEED_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD)
  : process.env.SEED_ADMIN_PASSWORD;
const cashierPassword = isBakeryDatabaseConfigured()
  ? (process.env.BAKERY_SEED_CASHIER_PASSWORD ??
    process.env.SEED_RECEPTIONIST_PASSWORD)
  : process.env.SEED_RECEPTIONIST_PASSWORD;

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
    console.error(
      `  ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function loginCookie(email: string, password: string) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  const setCookie = res.headers.get("set-cookie") ?? "";
  const body = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    message?: string;
    data?: Record<string, unknown>;
  };

  const match = setCookie.match(new RegExp(`${AUTH_COOKIE_NAME}=([^;]+)`));
  return {
    status: res.status,
    setCookie,
    token: match?.[1] ?? null,
    body,
  };
}

async function apiRequest(
  path: string,
  options: { method?: string; token?: string | null; body?: unknown } = {},
) {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options.token) {
    headers.Cookie = `${AUTH_COOKIE_NAME}=${options.token}`;
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const body = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    message?: string;
    data?: unknown;
    meta?: Record<string, unknown>;
  };

  return {
    status: res.status,
    setCookie: res.headers.get("set-cookie") ?? "",
    body,
  };
}

async function main() {
  await assertTestBackendReady(baseUrl);
  console.log(
    "\n=== SMOKE TEST TAHAP 2: AUTH, RBAC (ADMIN/CASHIER), REBRANDING & USERS ===\n",
  );

  // --- Bagian A: Unit check JWT, Cookie & RBAC ---
  record("Cookie sesi menggunakan nama ganzu_bakery_session", () => {
    assert.equal(AUTH_COOKIE_NAME, "ganzu_bakery_session");
  });

  record("JWT sign & verify berhasil untuk role ADMIN dan CASHIER", () => {
    const adminToken = signAccessToken({ id: "u-admin", role: "ADMIN" });
    const cashierToken = signAccessToken({ id: "u-cashier", role: "CASHIER" });

    const decodedAdmin = verifyAccessToken(adminToken);
    const decodedCashier = verifyAccessToken(cashierToken);

    assert.equal(decodedAdmin.sub, "u-admin");
    assert.equal(decodedAdmin.role, "ADMIN");
    assert.equal(decodedAdmin.iss, JWT_ISSUER);
    assert.equal(decodedAdmin.aud, JWT_AUDIENCE);

    assert.equal(decodedCashier.sub, "u-cashier");
    assert.equal(decodedCashier.role, "CASHIER");
  });

  record("JWT dengan role tidak valid (mis. RECEPTIONIST) ditolak oleh verifyAccessToken", () => {
    const badToken = jwt.sign(
      { role: "RECEPTIONIST", type: "access" },
      env.JWT_SECRET,
      {
        subject: "u-legacy",
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
        expiresIn: "5m",
      },
    );

    assert.throws(() => verifyAccessToken(badToken));
  });

  record("Middleware authorizeRole('ADMIN') mengizinkan ADMIN dan menolak CASHIER (403)", () => {
    const guard = authorizeRole("ADMIN");
    let adminErr: unknown = "NOT_CALLED";
    guard(
      { user: { id: "1", role: "ADMIN" } } as never,
      {} as never,
      (err?: unknown) => {
        adminErr = err;
      },
    );
    assert.equal(adminErr, undefined);

    let cashierErr: unknown = null;
    guard(
      { user: { id: "2", role: "CASHIER" } } as never,
      {} as never,
      (err?: unknown) => {
        cashierErr = err;
      },
    );
    assert.ok(cashierErr instanceof ApiError);
    assert.equal(cashierErr.statusCode, 403);
  });

  record("Middleware authorizeRole('ADMIN', 'CASHIER') mengizinkan Kasir dan menolak tanpa user (401)", () => {
    const guard = authorizeRole("ADMIN", "CASHIER");

    let cashierErr: unknown = "NOT_CALLED";
    guard(
      { user: { id: "2", role: "CASHIER" } } as never,
      {} as never,
      (err?: unknown) => {
        cashierErr = err;
      },
    );
    assert.equal(cashierErr, undefined);

    let unauthErr: unknown = null;
    guard({} as never, {} as never, (err?: unknown) => {
      unauthErr = err;
    });
    assert.ok(unauthErr instanceof ApiError);
    assert.equal(unauthErr.statusCode, 401);
  });

  record("Validasi schema manajemen pengguna (create, update, status, reset password)", () => {
    const valid = createUserSchema.parse({
      name: "Kasir Pagi",
      email: "KASIR.PAGI@GANZUBAKERY.LOCAL",
      password: "PasswordAman123",
      role: "CASHIER",
    });
    assert.equal(valid.email, "kasir.pagi@ganzubakery.local");
    assert.equal(valid.role, "CASHIER");

    assert.equal(
      createUserSchema.safeParse({
        name: "A",
        email: "bukan-email",
        password: "123",
        role: "OWNER",
      }).success,
      false,
    );

    assert.equal(
      updateUserSchema.safeParse({
        name: "Admin Baru",
        email: "admin2@ganzubakery.local",
        role: "ADMIN",
      }).success,
      true,
    );

    assert.equal(updateUserStatusSchema.safeParse({ isActive: false }).success, true);
    assert.equal(
      resetUserPasswordSchema.safeParse({ password: "short" }).success,
      false,
    );
  });

  // --- Bagian B: Live HTTP API Checks ---
  const rootRes = await apiRequest("/");
  record("GET / menampilkan branding GANZU BAKERY POS API", () => {
    assert.equal(rootRes.status, 200);
    assert.equal(rootRes.body.message, "GANZU BAKERY POS API");
    const data = rootRes.body.data as Record<string, unknown>;
    assert.equal(data.store, "GANZU BAKERY");
    assert.equal(data.users, "/api/users");
  });

  const healthRes = await apiRequest("/api/health");
  record("GET /api/health menampilkan service ganzu-bakery-pos-api", () => {
    assert.equal(healthRes.status, 200);
    const data = healthRes.body.data as Record<string, unknown>;
    assert.equal(data.service, "ganzu-bakery-pos-api");
    assert.equal(data.store, "GANZU BAKERY");
  });

  const unauthUsers = await apiRequest("/api/users");
  record("GET /api/users tanpa token ditolak (401)", () => {
    assert.equal(unauthUsers.status, 401);
  });

  if (adminPassword && cashierPassword) {
    const wrongPass = await loginCookie(adminEmail, "PasswordSalah123!");
    record("Login dengan password salah ditolak (401)", () => {
      assert.equal(wrongPass.status, 401);
      assert.equal(wrongPass.token, null);
    });

    const adminLogin = await loginCookie(adminEmail, adminPassword);
    record("Login Admin berhasil (200), cookie HttpOnly ganzu_bakery_session disetel, password tidak bocor", () => {
      assert.equal(adminLogin.status, 200);
      assert.ok(adminLogin.token, "Token cookie Admin wajib tersedia");
      assert.ok(adminLogin.setCookie.includes("HttpOnly"));
      assert.equal(adminLogin.body.data?.role, "ADMIN");
      assert.equal("password" in (adminLogin.body.data ?? {}), false);
    });

    const cashierLogin = await loginCookie(cashierEmail, cashierPassword);
    record("Login Kasir berhasil (200) dengan role CASHIER", () => {
      assert.equal(cashierLogin.status, 200);
      assert.ok(cashierLogin.token, "Token cookie Kasir wajib tersedia");
      assert.equal(cashierLogin.body.data?.role, "CASHIER");
    });

    const meAdmin = await apiRequest("/api/auth/me", { token: adminLogin.token });
    record("GET /api/auth/me mengembalikan profil ADMIN", () => {
      assert.equal(meAdmin.status, 200);
      assert.equal((meAdmin.body.data as Record<string, unknown>)?.role, "ADMIN");
    });

    const meCashier = await apiRequest("/api/auth/me", {
      token: cashierLogin.token,
    });
    record("GET /api/auth/me mengembalikan profil CASHIER", () => {
      assert.equal(meCashier.status, 200);
      assert.equal(
        (meCashier.body.data as Record<string, unknown>)?.role,
        "CASHIER",
      );
    });

    // RBAC Enforcement untuk Kasir
    const cashierGetUsers = await apiRequest("/api/users", {
      token: cashierLogin.token,
    });
    record("Kasir ditolak mengakses GET /api/users (403)", () => {
      assert.equal(cashierGetUsers.status, 403);
    });

    const cashierPostUsers = await apiRequest("/api/users", {
      method: "POST",
      token: cashierLogin.token,
      body: {
        name: "Illegal User",
        email: "illegal@ganzubakery.local",
        password: "Password123",
        role: "ADMIN",
      },
    });
    record("Kasir ditolak mengakses POST /api/users (403)", () => {
      assert.equal(cashierPostUsers.status, 403);
    });

    // Route legacy Hotel (/api/activity-logs, /api/reports/revenue) dinonaktifkan (404) pada runtime Bakery (Stage 9.2)
    // atau ditolak (403) jika mode legacy diaktifkan.
    const cashierLogs = await apiRequest("/api/activity-logs", {
      token: cashierLogin.token,
    });
    record("Route legacy GET /api/activity-logs tidak dapat diakses Kasir (404/403)", () => {
      assert.ok(cashierLogs.status === 404 || cashierLogs.status === 403);
    });

    const cashierRevenue = await apiRequest("/api/reports/revenue", {
      token: cashierLogin.token,
    });
    record("Route legacy GET /api/reports/revenue tidak dapat diakses Kasir (404/403)", () => {
      assert.ok(cashierRevenue.status === 404 || cashierRevenue.status === 403);
    });

    // Admin access to User Management
    const adminGetUsers = await apiRequest("/api/users", {
      token: adminLogin.token,
    });
    record("Admin dapat mengakses GET /api/users dengan ringkasan akun tanpa password (200)", () => {
      assert.equal(adminGetUsers.status, 200);
      assert.ok(Array.isArray(adminGetUsers.body.data));
      const rows = adminGetUsers.body.data as Array<Record<string, unknown>>;
      assert.ok(rows.length > 0);
      assert.equal("password" in rows[0], false);
      assert.ok(adminGetUsers.body.meta?.summary);
    });

    const invalidUserPost = await apiRequest("/api/users", {
      method: "POST",
      token: adminLogin.token,
      body: {
        name: "A",
        email: "invalid",
        password: "123",
        role: "CASHIER",
      },
    });
    record("POST /api/users dengan input tidak valid ditolak (422)", () => {
      assert.equal(invalidUserPost.status, 422);
    });

    if (!isBakeryDatabaseConfigured()) {
      const guardedWrite = await apiRequest("/api/users", {
        method: "POST",
        token: adminLogin.token,
        body: {
          name: "Kasir Uji",
          email: "kasir.uji@ganzubakery.local",
          password: "PasswordAman123",
          role: "CASHIER",
        },
      });
      record("Proteksi DB Hotel aktif: POST /api/users diblokir (503) sebelum BAKERY_DATABASE_URL diisi", () => {
        assert.equal(guardedWrite.status, 503);
      });
    }

    const logoutRes = await apiRequest("/api/auth/logout", {
      method: "POST",
      token: adminLogin.token,
    });
    record("POST /api/auth/logout berhasil dan membersihkan cookie ganzu_bakery_session", () => {
      assert.equal(logoutRes.status, 200);
      assert.ok(logoutRes.setCookie.includes(`${AUTH_COOKIE_NAME}=;`));
    });
  }

  console.log("\n==============================================================");
  console.log(`Hasil Smoke Test Tahap 2: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    console.error(`Kegagalan:\n${failures.join("\n")}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("[bakery-stage2-test] Unhandled error:", error);
  process.exit(1);
});
