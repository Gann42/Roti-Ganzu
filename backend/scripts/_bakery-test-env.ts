import { fileURLToPath } from "node:url";

import { config } from "dotenv";

import {
  assertBackendRunningOnTestDatabase,
  assertIsolatedBakeryTestUrl,
} from "../src/lib/bakery-db-guard.js";

/**
 * Bootstrap wajib untuk SELURUH script pengujian GANZU BAKERY (Stage 2–7).
 * Harus diimpor paling pertama sebelum `src/config/env.js` dan `src/lib/bakery-prisma.js`.
 *
 * Menjamin:
 * 1. Target DB testing eksplisit (`BAKERY_DB_TARGET="test"`).
 * 2. `BAKERY_TEST_DATABASE_URL` wajib terisi dan berbeda host dari `DATABASE_URL` (Hotel)
 *    serta `BAKERY_DATABASE_URL` (Bakery Live). Tidak pernah fallback ke database live.
 * 3. Helper `assertTestBackendReady(baseUrl)` menolak eksekusi bila server API yang berjalan
 *    tidak berada pada target database `"test"`.
 */

config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true,
});

process.env.BAKERY_DB_TARGET = "test";

assertIsolatedBakeryTestUrl({
  testUrl: process.env.BAKERY_TEST_DATABASE_URL,
  hotelUrl: process.env.DATABASE_URL,
  bakeryLiveUrl: process.env.BAKERY_DATABASE_URL,
});

export async function assertTestBackendReady(baseUrl: string): Promise<void> {
  await assertBackendRunningOnTestDatabase(baseUrl);
}
