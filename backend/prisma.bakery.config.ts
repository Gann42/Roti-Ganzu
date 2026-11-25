import { fileURLToPath } from "node:url";

import { config } from "dotenv";
import { defineConfig } from "prisma/config";

import {
  assertIsolatedBakeryTestUrl,
  isBakeryTestTargetActive,
  parsePgTarget,
} from "./src/lib/bakery-db-guard.js";

// Muat backend/.env tanpa bergantung pada current working directory.
config({
  path: fileURLToPath(new URL(".env", import.meta.url)),
  quiet: true,
});

const hotelUrl = process.env.DATABASE_URL?.trim() ?? "";
const bakeryUrl = process.env.BAKERY_DATABASE_URL?.trim() ?? "";
const testUrl = process.env.BAKERY_TEST_DATABASE_URL?.trim() ?? "";

let datasourceUrl: string;

if (isBakeryTestTargetActive()) {
  // Mode testing eksplisit: WAJIB memakai BAKERY_TEST_DATABASE_URL tanpa fallback ke BAKERY_DATABASE_URL.
  datasourceUrl = assertIsolatedBakeryTestUrl({
    testUrl,
    hotelUrl,
    bakeryLiveUrl: bakeryUrl,
  });
} else {
  // Pengaman wajib (Opsi A): cegah migrasi/seed Bakery POS mengenai database Hotel lama.
  const hotelTarget = parsePgTarget(hotelUrl);
  const bakeryTarget = parsePgTarget(bakeryUrl);
  if (
    bakeryUrl &&
    hotelUrl &&
    (bakeryUrl === hotelUrl ||
      (hotelTarget && bakeryTarget && hotelTarget.host === bakeryTarget.host))
  ) {
    throw new Error(
      "BAKERY_DATABASE_URL tidak boleh sama dengan DATABASE_URL (database Hotel). " +
        "Buat database/branch Neon baru khusus GANZU BAKERY POS terlebih dahulu.",
    );
  }
  datasourceUrl = bakeryUrl;
}

export default defineConfig({
  schema: "prisma/bakery/schema.prisma",
  migrations: {
    path: "prisma/bakery/migrations",
    seed: isBakeryTestTargetActive()
      ? "tsx scripts/bakery-test-seed.ts"
      : "tsx prisma/bakery/seed.ts",
  },
  datasource: {
    // Fallback kosong hanya untuk mode live saat `prisma generate` berjalan sebelum BAKERY_DATABASE_URL diisi.
    url: datasourceUrl,
  },
});
