import { PrismaPg } from "@prisma/adapter-pg";

import { env } from "../config/env.js";
import { PrismaClient } from "../generated/prisma-bakery/client.js";
import { ApiError } from "../utils/api-error.js";
import {
  assertIsolatedBakeryTestUrl,
  isBakeryTestTargetActive,
  parsePgTarget,
} from "./bakery-db-guard.js";

const globalForBakeryPrisma = globalThis as unknown as {
  bakeryPrisma?: PrismaClient;
};

export function getActiveBakeryDbTarget(): "live" | "test" {
  return isBakeryTestTargetActive() || env.BAKERY_DB_TARGET === "test"
    ? "test"
    : "live";
}

/**
 * Menentukan URL database GANZU BAKERY POS secara eksplisit:
 * - Mode "test" (BAKERY_DB_TARGET=test): WAJIB memakai BAKERY_TEST_DATABASE_URL
 *   dengan guard ketat (tanpa fallback ke BAKERY_DATABASE_URL / DATABASE_URL).
 * - Mode "live" (default): memakai BAKERY_DATABASE_URL yang terpisah dari DATABASE_URL Hotel.
 */
export function resolveBakeryDatabaseUrl(): string {
  if (getActiveBakeryDbTarget() === "test") {
    return assertIsolatedBakeryTestUrl({
      testUrl:
        process.env.BAKERY_TEST_DATABASE_URL ?? env.BAKERY_TEST_DATABASE_URL,
      hotelUrl: process.env.DATABASE_URL ?? env.DATABASE_URL,
      bakeryLiveUrl:
        process.env.BAKERY_DATABASE_URL ?? env.BAKERY_DATABASE_URL,
    });
  }

  const bakeryUrl = (
    process.env.BAKERY_DATABASE_URL ??
    env.BAKERY_DATABASE_URL ??
    ""
  ).trim();

  if (!bakeryUrl) {
    throw new Error(
      "BAKERY_DATABASE_URL belum diisi. Backend GANZU BAKERY menolak fallback ke DATABASE_URL (Hotel). " +
        "Konfigurasikan BAKERY_DATABASE_URL untuk database PostgreSQL khusus GANZU BAKERY POS.",
    );
  }

  const bakeryTarget = parsePgTarget(bakeryUrl);
  if (!bakeryTarget || !bakeryTarget.host) {
    throw new Error(
      "Format BAKERY_DATABASE_URL tidak valid (wajib URL PostgreSQL yang sah).",
    );
  }

  const hotelUrl = (process.env.DATABASE_URL ?? env.DATABASE_URL ?? "").trim();
  const hotelTarget = parsePgTarget(hotelUrl);
  if (
    hotelUrl &&
    (bakeryUrl === hotelUrl ||
      (hotelTarget && hotelTarget.host === bakeryTarget.host))
  ) {
    throw new Error(
      "BAKERY_DATABASE_URL tidak boleh sama dengan DATABASE_URL (database Hotel). " +
        "Gunakan database/branch PostgreSQL terpisah untuk GANZU BAKERY POS.",
    );
  }

  return bakeryUrl;
}

/**
 * Validasi fail-fast konfigurasi database GANZU BAKERY saat startup maupun pemeriksaan ketat.
 * Tidak pernah mencetak kredensial, username, password, atau hostname.
 */
export function assertBakeryDatabaseConfigured(): void {
  resolveBakeryDatabaseUrl();
}

export function isBakeryDatabaseConfigured(): boolean {
  try {
    return resolveBakeryDatabaseUrl().length > 0;
  } catch {
    return false;
  }
}

function createBakeryPrismaClient(): PrismaClient {
  const connectionString = resolveBakeryDatabaseUrl();
  const adapter = new PrismaPg({
    connectionString,
    max: env.DATABASE_POOL_MAX,
  });

  return new PrismaClient({
    adapter,
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

export function getBakeryPrisma(): PrismaClient {
  if (!globalForBakeryPrisma.bakeryPrisma) {
    globalForBakeryPrisma.bakeryPrisma = createBakeryPrismaClient();
  }

  return globalForBakeryPrisma.bakeryPrisma;
}

export function requireBakeryPrisma(featureLabel: string): PrismaClient {
  if (!isBakeryDatabaseConfigured()) {
    throw new ApiError(
      503,
      `Database GANZU BAKERY (${getActiveBakeryDbTarget()}) belum dikonfigurasi sehingga ${featureLabel} belum dapat diproses.`,
    );
  }

  return getBakeryPrisma();
}

export async function disconnectBakeryPrisma(): Promise<void> {
  if (globalForBakeryPrisma.bakeryPrisma) {
    await globalForBakeryPrisma.bakeryPrisma.$disconnect();
    globalForBakeryPrisma.bakeryPrisma = undefined;
  }
}
