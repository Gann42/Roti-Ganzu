import { fileURLToPath } from "node:url";

import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Muat backend/.env tanpa bergantung pada current working directory.
config({
  path: fileURLToPath(new URL(".env", import.meta.url)),
  quiet: true,
});

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Fallback kosong membuat perintah seperti `prisma generate` tetap bisa
    // dijalankan tanpa DATABASE_URL (misalnya saat CI atau postinstall).
    url: process.env.DATABASE_URL ?? "",
  },
});
