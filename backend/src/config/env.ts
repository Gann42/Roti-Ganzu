import { fileURLToPath } from "node:url";

import { config } from "dotenv";
import { z } from "zod";

// Selalu muat backend/.env, baik server dijalankan dari root maupun dari
// folder backend. Environment dari hosting tetap diprioritaskan karena dotenv
// tidak menimpa variabel yang sudah ada.
config({
  path: fileURLToPath(new URL("../../.env", import.meta.url)),
  quiet: true,
});

const isVercelRuntime =
  process.env.VERCEL === "1" || Boolean(process.env.VERCEL_ENV);

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().max(65535).default(4000),
  // Database eksternal/legacy (opsional). Dipakai hanya sebagai guard agar
  // BAKERY_DATABASE_URL dan BAKERY_TEST_DATABASE_URL tidak menunjuk ke database lama.
  DATABASE_URL: z.string().trim().default(""),
  // Database terpisah untuk GANZU BAKERY POS (Opsi A: branch/database Neon baru).
  BAKERY_DATABASE_URL: z.string().trim().optional(),
  // Database khusus testing terpisah (host wajib berbeda dari Bakery Live dan database eksternal lain).
  BAKERY_TEST_DATABASE_URL: z.string().trim().optional(),
  // Mode target DB Bakery: "live" (default operasional) atau "test" (eksplisit memakai BAKERY_TEST_DATABASE_URL).
  BAKERY_DB_TARGET: z.enum(["live", "test"]).default("live"),
  // Jumlah hop reverse proxy terpercaya (0 = akses langsung lokal, 1 = Vercel / reverse proxy 1 hop).
  // Dilarang menggunakan boolean `true` agar X-Forwarded-For tidak bisa di-spoof oleh klien.
  TRUST_PROXY_HOPS: z.coerce
    .number()
    .int()
    .min(0)
    .max(5)
    .default(isVercelRuntime ? 1 : 0),
  // Kebijakan SameSite cookie sesi: default "lax" (same-origin Vercel Services / lokal), "strict", atau "none".
  COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).optional(),
  // Ukuran pool koneksi PostgreSQL per instance (rekomendasi 3–5 untuk Neon pooled di Vercel Functions).
  DATABASE_POOL_MAX: z.coerce
    .number()
    .int()
    .positive()
    .max(100)
    .default(isVercelRuntime ? 3 : 5),
  // Token Vercel Blob untuk penyimpanan gambar produk permanen.
  BLOB_READ_WRITE_TOKEN: z.string().trim().default(""),
  CORS_ORIGIN: z
    .string()
    .trim()
    .min(1, "CORS_ORIGIN wajib diisi dengan origin frontend resmi.")
    .default("http://localhost:3000,http://127.0.0.1:3000"),
  JWT_SECRET: z
    .string()
    .trim()
    .min(
      32,
      "JWT_SECRET wajib diisi minimal 32 karakter. Buat nilai acak di backend/.env.",
    ),
  JWT_EXPIRES_IN: z
    .string()
    .trim()
    .regex(
      /^\d+[smhd]$/,
      "JWT_EXPIRES_IN harus berupa angka dengan satuan s, m, h, atau d (contoh: 1h).",
    )
    .default("1h"),
  // Midtrans Payment Gateway (opsional)
  MIDTRANS_IS_PRODUCTION: z.enum(["true", "false"]).default("false"),
  MIDTRANS_SERVER_KEY: z.string().trim().default(""),
  MIDTRANS_CLIENT_KEY: z.string().trim().default(""),
  MIDTRANS_MERCHANT_ID: z.string().trim().default(""),
});

export function parseStrictCorsOrigins(
  raw: string,
  nodeEnv: "development" | "test" | "production",
): string[] {
  const entries = raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (entries.length === 0) {
    throw new Error("CORS_ORIGIN tidak boleh kosong.");
  }

  const normalized = new Set<string>();
  for (const entry of entries) {
    if (entry === "*" || entry.includes("*")) {
      throw new Error(
        "CORS_ORIGIN tidak boleh menggunakan wildcard (*). Daftarkan origin frontend resmi secara eksplisit.",
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(entry);
    } catch {
      throw new Error(
        `CORS_ORIGIN mengandung format URL yang tidak valid: "${entry}".`,
      );
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(
        `CORS_ORIGIN hanya mendukung protokol http:// atau https:// (ditemukan "${entry}").`,
      );
    }

    if (nodeEnv === "production" && parsed.protocol !== "https:") {
      throw new Error(
        `CORS_ORIGIN pada mode production wajib menggunakan https:// (ditemukan "${entry}").`,
      );
    }

    normalized.add(parsed.origin);
  }

  return Array.from(normalized);
}

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Konfigurasi environment tidak valid:");
  for (const issue of result.error.issues) {
    console.error(`- ${issue.path.join(".") || "env"}: ${issue.message}`);
  }
  process.exit(1);
}

const parsed = result.data;

let corsOrigins: string[];
try {
  corsOrigins = parseStrictCorsOrigins(parsed.CORS_ORIGIN, parsed.NODE_ENV);
} catch (error) {
  console.error(
    "Konfigurasi CORS_ORIGIN tidak valid:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
}

export const env = {
  ...parsed,
  isVercel: isVercelRuntime,
  midtransIsProduction: parsed.MIDTRANS_IS_PRODUCTION === "true",
  corsOrigins,
};
