import { app } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";

const server = app.listen(env.PORT, () => {
  console.log(
    `[server] Pohon Inn API berjalan di http://localhost:${env.PORT} (${env.NODE_ENV})`,
  );
});

async function shutdown(signal: NodeJS.Signals) {
  console.log(`[server] ${signal} diterima, menutup server...`);

  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });

  setTimeout(() => {
    console.error("[server] Penutupan melewati batas waktu, keluar paksa.");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
