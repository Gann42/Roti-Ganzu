import { app } from "./app.js";
import { assertBakeryDatabaseConfigured } from "./lib/bakery-prisma.js";

/**
 * Entrypoint serverless Express untuk Vercel Functions / Vercel Services.
 * Tidak memanggil app.listen(); runtime Vercel menangani lifecycle HTTP request.
 * Pengembang lokal tetap menjalankan backend via src/server.ts.
 */
try {
  assertBakeryDatabaseConfigured();
} catch (error) {
  console.error(
    "[vercel] Konfigurasi database GANZU BAKERY belum valid:",
    error instanceof Error ? error.message : String(error),
  );
}

export { app };
export default app;
