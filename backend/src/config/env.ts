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

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().max(65535).default(4000),
  DATABASE_URL: z
    .string()
    .trim()
    .min(1, "DATABASE_URL wajib diisi. Salin backend/.env.example ke backend/.env."),
  // Ukuran pool koneksi PostgreSQL. Default 10 sesuai perilaku driver `pg`.
  // Turunkan bila memakai layanan database dengan batas koneksi ketat.
  DATABASE_POOL_MAX: z.coerce.number().int().positive().max(100).default(10),
  CORS_ORIGIN: z
    .string()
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
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Konfigurasi environment tidak valid:");
  for (const issue of result.error.issues) {
    console.error(`- ${issue.path.join(".") || "env"}: ${issue.message}`);
  }
  process.exit(1);
}

const parsed = result.data;

export const env = {
  ...parsed,
  corsOrigins: parsed.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
};
