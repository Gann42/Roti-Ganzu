import { fileURLToPath } from "node:url";

import { config } from "dotenv";
import pg from "pg";

import { assertIsolatedBakeryTestUrl } from "../src/lib/bakery-db-guard.js";

/**
 * Runner seed KHUSUS DATABASE TESTING (`BAKERY_TEST_DATABASE_URL`).
 * Menolak eksekusi jika BAKERY_TEST_DATABASE_URL kosong, sama dengan Hotel/Live,
 * atau mengandung tabel Hotel.
 */

config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true,
});

process.env.BAKERY_DB_TARGET = "test";

const verifiedTestUrl = assertIsolatedBakeryTestUrl({
  testUrl: process.env.BAKERY_TEST_DATABASE_URL,
  hotelUrl: process.env.DATABASE_URL,
  bakeryLiveUrl: process.env.BAKERY_DATABASE_URL,
});

const HOTEL_TABLES = [
  "rooms",
  "room_types",
  "guests",
  "reservations",
  "invoices",
  "payments",
];

async function run() {
  const client = new pg.Client({ connectionString: verifiedTestUrl });
  await client.connect();
  try {
    const tablesRes = await client.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
    );
    const tables = tablesRes.rows.map((r) => r.tablename);
    const foundHotel = tables.filter((t) => HOTEL_TABLES.includes(t));
    if (foundHotel.length > 0) {
      throw new Error(
        `GUARD ISOLASI: Ditemukan tabel Hotel pada database testing (${foundHotel.join(", ")}). Seed dibatalkan.`,
      );
    }
    if (!tables.includes("users") || !tables.includes("purchases")) {
      throw new Error(
        "Database testing belum termigrasi (tabel Bakery belum lengkap). Jalankan npm run bakery:test:db:deploy terlebih dahulu.",
      );
    }
  } finally {
    await client.end();
  }

  console.log(
    "[bakery-test-seed] Guard isolasi PASS -> menjalankan seed GANZU BAKERY pada BAKERY_TEST_DATABASE_URL...",
  );

  // Import seed Bakery setelah BAKERY_DB_TARGET="test" aktif sehingga getBakeryPrisma()
  // secara eksklusif terhubung ke BAKERY_TEST_DATABASE_URL.
  await import("../prisma/bakery/seed.js");
}

run().catch((err) => {
  console.error(
    "[bakery-test-seed] Gagal:",
    err instanceof Error ? err.message : String(err),
  );
  process.exit(1);
});
