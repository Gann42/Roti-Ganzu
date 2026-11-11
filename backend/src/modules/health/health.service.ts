import { prisma } from "../../lib/prisma.js";

export function getApiStatus() {
  return {
    status: "up" as const,
    service: "pohon-inn-api",
    version: "0.1.0",
    environment: process.env.NODE_ENV ?? "development",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}

export async function getDatabaseStatus() {
  const startedAt = performance.now();
  await prisma.$queryRaw`SELECT 1`;

  return {
    status: "up" as const,
    latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
    timestamp: new Date().toISOString(),
  };
}
