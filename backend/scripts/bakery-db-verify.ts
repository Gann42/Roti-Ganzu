import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import "../src/config/env.js";
import { Prisma } from "../src/generated/prisma-bakery/client.js";
import {
  disconnectBakeryPrisma,
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
} from "../src/lib/bakery-prisma.js";

/**
 * Verifikasi Tahap 1 — Skema Database, Migrasi, dan Isolasi DB GANZU BAKERY POS.
 * Tidak mencetak connection string, password, atau kredensial apa pun.
 */

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(currentDir, "..");

let passed = 0;
let failed = 0;

function check(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS ${passed + failed}. ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${passed + failed}. ${name}`);
    console.error(
      `  ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function main() {
  console.log("\n=== VERIFIKASI TAHAP 1: DATABASE & PRISMA GANZU BAKERY POS ===\n");

  const expectedModels = [
    "StoreSetting",
    "User",
    "Category",
    "Supplier",
    "Product",
    "StockMovement",
    "Sale",
    "SaleItem",
    "SalePayment",
    "ActivityLog",
    "Purchase",
    "PurchaseItem",
    "PurchaseReceipt",
    "PurchaseReceiptItem",
    "PurchasePayment",
    "Recipe",
    "RecipeItem",
    "Production",
    "ProductionIngredient",
  ];

  // 1. Cek model hasil generate Prisma Client Bakery
  check("Prisma Client Bakery memiliki seluruh 19 model yang direncanakan (Tahap 1–8)", () => {
    const modelNames = Object.keys(Prisma.ModelName);
    for (const model of expectedModels) {
      assert.ok(
        modelNames.includes(model),
        `Model ${model} tidak ditemukan pada Prisma Client Bakery`,
      );
    }
    assert.equal(modelNames.length, expectedModels.length);
  });

  // 2. Cek keberadaan file migration & migration_lock.toml
  const migrationPath = path.join(
    backendRoot,
    "prisma",
    "bakery",
    "migrations",
    "20261118000000_init_ganzu_bakery_pos",
    "migration.sql",
  );
  const lockPath = path.join(
    backendRoot,
    "prisma",
    "bakery",
    "migrations",
    "migration_lock.toml",
  );

  check("File migration.sql dan migration_lock.toml tersedia", () => {
    assert.ok(fs.existsSync(migrationPath), "migration.sql tidak ditemukan");
    assert.ok(fs.existsSync(lockPath), "migration_lock.toml tidak ditemukan");
    const lockContent = fs.readFileSync(lockPath, "utf8");
    assert.ok(lockContent.includes('provider = "postgresql"'));
  });

  // 3. Cek isi migration SQL: tabel, anti-double transaction, stok >= 0, case-insensitive unique
  check("Migration SQL memuat proteksi anti-transaksi ganda (idempotency_key) & stok >= 0", () => {
    const sql = fs.readFileSync(migrationPath, "utf8");
    assert.ok(sql.includes('CREATE TABLE "store_settings"'));
    assert.ok(sql.includes('CREATE TABLE "users"'));
    assert.ok(sql.includes('CREATE TABLE "categories"'));
    assert.ok(sql.includes('CREATE TABLE "suppliers"'));
    assert.ok(sql.includes('CREATE TABLE "products"'));
    assert.ok(sql.includes('CREATE TABLE "stock_movements"'));
    assert.ok(sql.includes('CREATE TABLE "sales"'));
    assert.ok(sql.includes('CREATE TABLE "sale_items"'));
    assert.ok(sql.includes('CREATE TABLE "sale_payments"'));
    assert.ok(sql.includes('CREATE TABLE "activity_logs"'));
    assert.ok(
      sql.includes('CREATE UNIQUE INDEX "sales_idempotency_key_key"'),
      "Unique index idempotency_key wajib ada untuk mencegah transaksi ganda",
    );
    assert.ok(
      sql.includes('CHECK ("stock" >= 0)'),
      "CHECK constraint stock >= 0 wajib ada",
    );
    assert.ok(
      sql.includes('CREATE UNIQUE INDEX "products_sku_lower_key"'),
      "Unique index SKU case-insensitive wajib ada",
    );
    assert.ok(
      sql.includes('CREATE UNIQUE INDEX "categories_name_lower_key"'),
      "Unique index nama kategori case-insensitive wajib ada",
    );
    assert.ok(
      sql.includes("ENUM ('ADMIN', 'CASHIER')"),
      "Enum user_role harus ADMIN dan CASHIER",
    );
  });

  // 4. Pastikan schema Prisma legacy Hotel sudah dibersihkan dan hanya schema Bakery yang aktif
  check("Schema Prisma tunggal GANZU BAKERY POS aktif dan bebas schema Hotel legacy", () => {
    const legacyHotelSchemaPath = path.join(backendRoot, "prisma", "schema.prisma");
    const bakerySchemaPath = path.join(
      backendRoot,
      "prisma",
      "bakery",
      "schema.prisma",
    );
    assert.equal(fs.existsSync(legacyHotelSchemaPath), false);
    assert.ok(fs.existsSync(bakerySchemaPath));
    const bakerySchema = fs.readFileSync(bakerySchemaPath, "utf8");
    assert.ok(bakerySchema.includes("model Product"));
    assert.ok(bakerySchema.includes("model Sale"));
  });

  // 5. Cek keamanan BAKERY_DATABASE_URL tidak sama dengan DATABASE_URL (string maupun host+database)
  check("BAKERY_DATABASE_URL tidak menunjuk ke database Hotel (DATABASE_URL)", () => {
    const bakeryUrl = process.env.BAKERY_DATABASE_URL?.trim() ?? "";
    const hotelUrl = process.env.DATABASE_URL?.trim() ?? "";
    if (bakeryUrl && hotelUrl) {
      assert.notEqual(
        bakeryUrl,
        hotelUrl,
        "BAKERY_DATABASE_URL tidak boleh sama dengan DATABASE_URL (Hotel)",
      );

      const parsedBakery = new URL(bakeryUrl);
      const parsedHotel = new URL(hotelUrl);
      const sameTarget =
        parsedBakery.hostname.toLowerCase() ===
          parsedHotel.hostname.toLowerCase() &&
        (parsedBakery.port || "5432") === (parsedHotel.port || "5432") &&
        parsedBakery.pathname.replace(/^\/+/, "") ===
          parsedHotel.pathname.replace(/^\/+/, "");

      assert.equal(
        sameTarget,
        false,
        "BAKERY_DATABASE_URL menunjuk ke host dan nama database yang sama dengan DATABASE_URL (Hotel). Gunakan database atau branch Neon terpisah.",
      );
    }
  });

  // 6. Jika BAKERY_DATABASE_URL sudah diisi, uji koneksi live & pastikan bukan DB Hotel
  if (isBakeryDatabaseConfigured()) {
    try {
      const prisma = getBakeryPrisma();
      const dbMeta = await prisma.$queryRaw<Array<{ db_name: string }>>`
        SELECT current_database() AS db_name
      `;
      const dbName = dbMeta[0]?.db_name ?? "unknown";
      passed += 1;
      console.log(
        `PASS ${passed + failed}. Koneksi live ke PostgreSQL GANZU BAKERY berhasil (database: ${dbName})`,
      );

      // Pastikan database target TIDAK berisi tabel khusus Hotel Management System
      const publicTables = await prisma.$queryRaw<Array<{ table_name: string }>>`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      `;
      const tableNames = new Set(publicTables.map((row) => row.table_name));
      const hotelOnlyTables = ["reservations", "rooms", "room_types", "guests"];
      const foundHotelTables = hotelOnlyTables.filter((t) => tableNames.has(t));

      if (foundHotelTables.length > 0) {
        failed += 1;
        console.error(
          `FAIL ${passed + failed}. Target BAKERY_DATABASE_URL terdeteksi mengandung tabel Hotel (${foundHotelTables.join(", ")}). Migrasi dibatalkan demi keamanan data Hotel!`,
        );
      } else {
        passed += 1;
        console.log(
          `PASS ${passed + failed}. Target database terverifikasi bersih dari tabel Hotel (total tabel public saat ini: ${tableNames.size})`,
        );
      }
    } catch (error) {
      failed += 1;
      console.error(`FAIL ${passed + failed}. Koneksi live ke PostgreSQL GANZU BAKERY gagal`);
      console.error(`  ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      await disconnectBakeryPrisma();
    }
  } else {
    console.log(
      "INFO: BAKERY_DATABASE_URL belum diisi di backend/.env. " +
        "Koneksi live akan diuji setelah Anda membuat database/branch Neon baru dan mengisi BAKERY_DATABASE_URL.",
    );
  }

  console.log("\n==============================================================");
  console.log(`Hasil Verifikasi Tahap 1: ${passed} lulus, ${failed} gagal.`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("[bakery-db-verify] Unhandled error:", error);
  process.exit(1);
});
