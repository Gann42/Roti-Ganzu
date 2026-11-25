import { fileURLToPath } from "node:url";

import { config } from "dotenv";
import { defineConfig } from "prisma/config";

import { assertIsolatedBakeryTestUrl } from "./src/lib/bakery-db-guard.js";

// Muat backend/.env tanpa menimpa env proses yang sudah ada.
config({
  path: fileURLToPath(new URL(".env", import.meta.url)),
  quiet: true,
});

// Konfigurasi Prisma KHUSUS DATABASE TESTING GANZU BAKERY.
// Wajib membaca BAKERY_TEST_DATABASE_URL, menolak jika kosong, dan menolak jika host sama
// dengan DATABASE_URL (Hotel) atau BAKERY_DATABASE_URL (Bakery Live).
const testDatabaseUrl = assertIsolatedBakeryTestUrl({
  testUrl: process.env.BAKERY_TEST_DATABASE_URL,
  hotelUrl: process.env.DATABASE_URL,
  bakeryLiveUrl: process.env.BAKERY_DATABASE_URL,
});

export default defineConfig({
  schema: "prisma/bakery/schema.prisma",
  migrations: {
    path: "prisma/bakery/migrations",
    seed: "tsx scripts/bakery-test-seed.ts",
  },
  datasource: {
    url: testDatabaseUrl,
  },
});
