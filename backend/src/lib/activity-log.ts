import type { Prisma } from "../generated/prisma/client.js";

export interface ActivityLogInput {
  userId: string;
  action: string;
  description: string;
  entity: string;
  entityId?: string;
}

/**
 * Menulis jejak audit di dalam transaksi yang sama dengan perubahan data.
 * Bila perubahan gagal, log ikut dibatalkan sehingga audit tidak mencatat
 * tindakan yang tidak benar-benar tersimpan.
 */
export function recordActivity(
  tx: Prisma.TransactionClient,
  input: ActivityLogInput,
) {
  return tx.activityLog.create({
    data: {
      userId: input.userId,
      action: input.action,
      description: input.description,
      entity: input.entity,
      entityId: input.entityId,
    },
  });
}
