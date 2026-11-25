import {
  getActiveBakeryDbTarget,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";

export function getApiStatus() {
  return {
    status: "up" as const,
    service: "ganzu-bakery-pos-api",
    store: "GANZU BAKERY",
    version: "0.2.0",
    environment: process.env.NODE_ENV ?? "development",
    bakeryDatabaseConfigured: isBakeryDatabaseConfigured(),
    bakeryDbTarget: getActiveBakeryDbTarget(),
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}

export async function getDatabaseStatus() {
  const startedAt = performance.now();
  const db = requireBakeryPrisma("pemeriksaan kesehatan database");
  await db.$queryRaw`SELECT 1`;

  return {
    status: "up" as const,
    databaseMode: "ganzu-bakery" as const,
    bakeryDbTarget: getActiveBakeryDbTarget(),
    latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
    timestamp: new Date().toISOString(),
  };
}
