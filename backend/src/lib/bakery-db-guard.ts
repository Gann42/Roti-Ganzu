/**
 * Guard isolasi database GANZU BAKERY POS.
 * Memastikan database testing (`BAKERY_TEST_DATABASE_URL`) selalu terpisah penuh
 * dari database Hotel (`DATABASE_URL`) dan database Bakery Live (`BAKERY_DATABASE_URL`).
 * Tidak pernah mencetak kredensial, username, password, hostname, atau connection string.
 */

export interface ParsedPgTarget {
  protocol: string;
  host: string;
  port: string;
  database: string;
}

export function parsePgTarget(raw: string | undefined): ParsedPgTarget | null {
  if (!raw || raw.trim().length === 0) {
    return null;
  }

  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
      return null;
    }
    return {
      protocol: parsed.protocol,
      host: parsed.hostname.toLowerCase(),
      port: parsed.port || "5432",
      database: parsed.pathname.replace(/^\//, ""),
    };
  } catch {
    return null;
  }
}

export function isBakeryTestTargetActive(): boolean {
  return (process.env.BAKERY_DB_TARGET ?? "").trim().toLowerCase() === "test";
}

export interface AssertIsolatedTestUrlInput {
  testUrl?: string;
  hotelUrl?: string;
  bakeryLiveUrl?: string;
}

/**
 * Validasi ketat untuk seluruh operasi testing (migration, seed, backend testing, integration test):
 * 1. Menolak jika BAKERY_TEST_DATABASE_URL kosong atau tidak valid (NO fallback ke BAKERY_DATABASE_URL).
 * 2. Menolak jika host atau target penuh sama dengan DATABASE_URL (Hotel).
 * 3. Menolak jika host atau target penuh sama dengan BAKERY_DATABASE_URL (Bakery Live).
 */
export function assertIsolatedBakeryTestUrl(
  input: AssertIsolatedTestUrlInput,
): string {
  const testRaw = input.testUrl?.trim() ?? "";
  const hotelRaw = input.hotelUrl?.trim() ?? "";
  const liveRaw = input.bakeryLiveUrl?.trim() ?? "";

  if (!testRaw) {
    throw new Error(
      "GUARD ISOLASI: BAKERY_TEST_DATABASE_URL kosong. " +
        "Pengujian DILARANG fallback otomatis ke BAKERY_DATABASE_URL (live). " +
        "Konfigurasikan BAKERY_TEST_DATABASE_URL di backend/.env terlebih dahulu.",
    );
  }

  const testTarget = parsePgTarget(testRaw);
  if (!testTarget || !testTarget.host) {
    throw new Error(
      "GUARD ISOLASI: Format BAKERY_TEST_DATABASE_URL tidak valid (harus URL PostgreSQL).",
    );
  }

  if (hotelRaw) {
    const hotelTarget = parsePgTarget(hotelRaw);
    if (
      testRaw === hotelRaw ||
      (hotelTarget && testTarget.host === hotelTarget.host)
    ) {
      throw new Error(
        "GUARD ISOLASI: BAKERY_TEST_DATABASE_URL menggunakan host yang sama dengan DATABASE_URL (Hotel). " +
          "Eksekusi testing dibatalkan untuk melindungi database Hotel.",
      );
    }
  }

  if (liveRaw) {
    const liveTarget = parsePgTarget(liveRaw);
    if (
      testRaw === liveRaw ||
      (liveTarget && testTarget.host === liveTarget.host)
    ) {
      throw new Error(
        "GUARD ISOLASI: BAKERY_TEST_DATABASE_URL menggunakan host yang sama dengan BAKERY_DATABASE_URL (Bakery Live). " +
          "Eksekusi testing dibatalkan untuk melindungi database Bakery Live.",
      );
    }
  }

  return testRaw;
}

/**
 * Memastikan server API yang sedang diuji benar-benar berjalan pada target database testing.
 */
export async function assertBackendRunningOnTestDatabase(
  baseUrl: string,
): Promise<void> {
  const res = await fetch(`${baseUrl}/api/health`, {
    headers: { Accept: "application/json" },
  }).catch(() => null);

  if (!res || !res.ok) {
    throw new Error(
      `GUARD ISOLASI: Backend testing di ${baseUrl} tidak dapat dijangkau (pastikan backend testing dijalankan dengan BAKERY_DB_TARGET=test).`,
    );
  }

  const body = (await res.json().catch(() => ({}))) as {
    data?: { bakeryDbTarget?: string; bakeryDatabaseConfigured?: boolean };
  };

  if (body.data?.bakeryDbTarget !== "test") {
    throw new Error(
      `GUARD ISOLASI: Backend di ${baseUrl} sedang berjalan pada target "${body.data?.bakeryDbTarget ?? "unknown"}" (BUKAN "test"). ` +
        "Pengujian DIBATALKAN agar tidak menulis ke database Bakery Live!",
    );
  }

  if (!body.data?.bakeryDatabaseConfigured) {
    throw new Error(
      `GUARD ISOLASI: Backend testing di ${baseUrl} melaporkan bakeryDatabaseConfigured=false.`,
    );
  }
}
