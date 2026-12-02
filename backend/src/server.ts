import { app } from "./app.js";
import { env } from "./config/env.js";
import {
  assertBakeryDatabaseConfigured,
  disconnectBakeryPrisma,
  getActiveBakeryDbTarget,
} from "./lib/bakery-prisma.js";

// Fail-fast saat startup: backend GANZU BAKERY wajib memiliki database Bakery valid
// dan tidak pernah fallback ke DATABASE_URL milik database eksternal/legacy.
try {
  assertBakeryDatabaseConfigured();
} catch (error) {
  console.error(
    "[server] Konfigurasi database GANZU BAKERY tidak valid:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
}

const server = app.listen(env.PORT, "0.0.0.0", () => {
  console.log(
    `[server] GANZU BAKERY POS API berjalan di http://0.0.0.0:${env.PORT} (${env.NODE_ENV}, dbTarget=${getActiveBakeryDbTarget()}, trustProxyHops=${env.TRUST_PROXY_HOPS})`,
  );
});

async function shutdown(signal: NodeJS.Signals) {
  console.log(`[server] ${signal} diterima, menutup server...`);

  server.close(async () => {
    await Promise.allSettled([disconnectBakeryPrisma()]);
    process.exit(0);
  });

  setTimeout(() => {
    console.error("[server] Penutupan melewati batas waktu, keluar paksa.");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
