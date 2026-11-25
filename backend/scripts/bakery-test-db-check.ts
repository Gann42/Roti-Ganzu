import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { config } from "dotenv";
import pg from "pg";

import {
  assertIsolatedBakeryTestUrl,
  parsePgTarget,
} from "../src/lib/bakery-db-guard.js";

/**
 * Verifikasi isolasi database testing GANZU BAKERY POS (Read-Only).
 * Tidak pernah mencetak kredensial, username, password, hostname, atau connection string.
 */

config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  quiet: true,
});

const HOTEL_TABLES = [
  "rooms",
  "room_types",
  "guests",
  "reservations",
  "invoices",
  "payments",
];

let passed = 0;
let failed = 0;

function pass(label: string) {
  passed += 1;
  console.log(`PASS ${passed + failed}. ${label}`);
}

function fail(label: string, err: unknown) {
  failed += 1;
  console.error(`FAIL ${passed + failed}. ${label}`);
  console.error(`  ${err instanceof Error ? err.message : String(err)}`);
}

async function main() {
  console.log(
    "\n=== VERIFIKASI ISOLASI DATABASE TESTING (BAKERY_TEST_DATABASE_URL) ===\n",
  );

  let verifiedTestUrl = "";
  try {
    verifiedTestUrl = assertIsolatedBakeryTestUrl({
      testUrl: process.env.BAKERY_TEST_DATABASE_URL,
      hotelUrl: process.env.DATABASE_URL,
      bakeryLiveUrl: process.env.BAKERY_DATABASE_URL,
    });
    pass(
      "BAKERY_TEST_DATABASE_URL valid & guard menolak fallback ke database live",
    );
  } catch (err) {
    fail(
      "BAKERY_TEST_DATABASE_URL valid & guard menolak fallback ke database live",
      err,
    );
  }

  try {
    const hotelTarget = parsePgTarget(process.env.DATABASE_URL);
    const liveTarget = parsePgTarget(process.env.BAKERY_DATABASE_URL);
    const testTarget = parsePgTarget(verifiedTestUrl);
    assert.ok(hotelTarget && liveTarget && testTarget);
    assert.notEqual(testTarget.host, hotelTarget.host);
    assert.notEqual(testTarget.host, liveTarget.host);
    assert.equal(
      new Set([hotelTarget.host, liveTarget.host, testTarget.host]).size,
      3,
    );
    pass(
      "Host BAKERY_TEST_DATABASE_URL terverifikasi berbeda dari Hotel (DATABASE_URL) dan Bakery Live (BAKERY_DATABASE_URL)",
    );
  } catch (err) {
    fail(
      "Host BAKERY_TEST_DATABASE_URL berbeda dari Hotel & Bakery Live",
      err,
    );
  }

  if (verifiedTestUrl) {
    const client = new pg.Client({ connectionString: verifiedTestUrl });
    try {
      await client.connect();
      const dbMeta = await client.query<{ db: string; schema: string }>(
        "SELECT current_database() AS db, current_schema() AS schema",
      );
      pass(
        `Koneksi read-only ke database testing berhasil (database: ${dbMeta.rows[0]?.db ?? "unknown"}, schema: ${dbMeta.rows[0]?.schema ?? "public"})`,
      );

      const tablesRes = await client.query<{ tablename: string }>(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename",
      );
      const tables = tablesRes.rows.map((r) => r.tablename);
      const hotelMatches = tables.filter((t) => HOTEL_TABLES.includes(t));
      assert.equal(
        hotelMatches.length,
        0,
        `Ditemukan tabel Hotel pada database testing: ${hotelMatches.join(", ")}`,
      );
      pass(
        `Database testing bersih dari tabel Hotel (total tabel public saat ini: ${tables.length})`,
      );
    } catch (err) {
      fail("Koneksi & pemeriksaan skema database testing", err);
    } finally {
      await client.end().catch(() => {});
    }
  }

  console.log("\n==============================================================");
  console.log(
    `Hasil Verifikasi Database Testing: ${passed} lulus, ${failed} gagal.`,
  );
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
