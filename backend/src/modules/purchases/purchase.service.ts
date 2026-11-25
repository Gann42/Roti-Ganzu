import crypto from "node:crypto";

import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";
import { ApiError } from "../../utils/api-error.js";
import {
  formatJakartaDate,
  jakartaDateRangeToUtc,
} from "../../utils/jakarta-time.js";
import type {
  CreatePurchaseInput,
  ListPurchasesQuery,
  PurchasePaymentMethodValue,
  PurchasePaymentStatusValue,
  PurchaseStatusValue,
  ReceivePurchaseInput,
  RecordPurchasePaymentInput,
  UpdatePurchaseInput,
  UpdatePurchaseStatusInput,
} from "./purchase.schema.js";

const TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 15_000,
} as const;

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function generateDocumentNumber(prefix: "PO" | "GRN" | "PPY"): string {
  const datePart = formatJakartaDate().replace(/-/g, "");
  const randomHex = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${datePart}-${randomHex}`;
}

function parseInputDate(
  raw: string | null | undefined,
  fallbackNow = true,
): Date | null {
  if (!raw) {
    return fallbackNow ? new Date() : null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    // Jika hanya tanggal (YYYY-MM-DD), gunakan waktu tengah hari WIB agar tanggal Jakarta tetap konsisten
    return new Date(`${raw}T12:00:00.000+07:00`);
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw ApiError.badRequest("Format tanggal tidak valid.");
  }
  return parsed;
}

const purchaseDetailInclude = {
  supplier: {
    select: {
      id: true,
      name: true,
      contactPerson: true,
      phone: true,
      email: true,
      address: true,
      isActive: true,
    },
  },
  creator: {
    select: { id: true, name: true, role: true },
  },
  updater: {
    select: { id: true, name: true, role: true },
  },
  items: {
    orderBy: { createdAt: "asc" },
  },
  receipts: {
    orderBy: { receivedAt: "desc" },
    include: {
      receiver: { select: { id: true, name: true, role: true } },
      items: { orderBy: { createdAt: "asc" } },
    },
  },
  payments: {
    orderBy: { paidAt: "desc" },
    include: {
      creator: { select: { id: true, name: true, role: true } },
    },
  },
} satisfies BakeryPrisma.PurchaseInclude;

type PurchaseWithRelations = BakeryPrisma.PurchaseGetPayload<{
  include: typeof purchaseDetailInclude;
}>;

export interface PurchaseItemDTO {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  remainingQuantity: number;
  unitCost: number;
  subtotal: number;
  notes: string | null;
}

export interface PurchaseReceiptItemDTO {
  id: string;
  purchaseItemId: string;
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  quantityReceived: number;
  unitCost: number;
  stockBefore: number;
  stockAfter: number;
}

export interface PurchaseReceiptDTO {
  id: string;
  receiptNumber: string;
  receivedAt: Date;
  notes: string | null;
  receiver: { id: string; name: string; role: string };
  items: PurchaseReceiptItemDTO[];
  totalQuantityReceived: number;
}

export interface PurchasePaymentDTO {
  id: string;
  paymentNumber: string;
  amount: number;
  method: PurchasePaymentMethodValue;
  paidAt: Date;
  referenceNumber: string | null;
  notes: string | null;
  creator: { id: string; name: string; role: string };
}

export interface PurchaseDTO {
  id: string;
  purchaseNumber: string;
  supplierId: string;
  supplier: {
    id: string;
    name: string;
    contactPerson: string | null;
    phone: string;
    email: string | null;
    address: string | null;
    isActive: boolean;
  };
  status: PurchaseStatusValue;
  paymentStatus: PurchasePaymentStatusValue;
  purchaseDate: Date;
  expectedDate: Date | null;
  orderedAt: Date | null;
  receivedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  subtotal: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  notes: string | null;
  creator: { id: string; name: string; role: string };
  updater: { id: string; name: string; role: string } | null;
  items: PurchaseItemDTO[];
  receipts: PurchaseReceiptDTO[];
  payments: PurchasePaymentDTO[];
  totalOrderedQuantity: number;
  totalReceivedQuantity: number;
  totalRemainingQuantity: number;
  createdAt: Date;
  updatedAt: Date;
}

function mapPurchase(row: PurchaseWithRelations): PurchaseDTO {
  const items: PurchaseItemDTO[] = row.items.map((item) => ({
    id: item.id,
    productId: item.productId,
    productSku: item.productSku,
    productName: item.productName,
    unit: item.unit,
    orderedQuantity: item.orderedQuantity,
    receivedQuantity: item.receivedQuantity,
    remainingQuantity: Math.max(0, item.orderedQuantity - item.receivedQuantity),
    unitCost: Number(item.unitCost),
    subtotal: Number(item.subtotal),
    notes: item.notes,
  }));

  const receipts: PurchaseReceiptDTO[] = row.receipts.map((receipt) => ({
    id: receipt.id,
    receiptNumber: receipt.receiptNumber,
    receivedAt: receipt.receivedAt,
    notes: receipt.notes,
    receiver: receipt.receiver,
    items: receipt.items.map((ri) => ({
      id: ri.id,
      purchaseItemId: ri.purchaseItemId,
      productId: ri.productId,
      productSku: ri.productSku,
      productName: ri.productName,
      unit: ri.unit,
      quantityReceived: ri.quantityReceived,
      unitCost: Number(ri.unitCost),
      stockBefore: ri.stockBefore,
      stockAfter: ri.stockAfter,
    })),
    totalQuantityReceived: receipt.items.reduce(
      (sum, ri) => sum + ri.quantityReceived,
      0,
    ),
  }));

  const payments: PurchasePaymentDTO[] = row.payments.map((payment) => ({
    id: payment.id,
    paymentNumber: payment.paymentNumber,
    amount: Number(payment.amount),
    method: payment.method,
    paidAt: payment.paidAt,
    referenceNumber: payment.referenceNumber,
    notes: payment.notes,
    creator: payment.creator,
  }));

  const totalOrderedQuantity = items.reduce(
    (sum, i) => sum + i.orderedQuantity,
    0,
  );
  const totalReceivedQuantity = items.reduce(
    (sum, i) => sum + i.receivedQuantity,
    0,
  );

  return {
    id: row.id,
    purchaseNumber: row.purchaseNumber,
    supplierId: row.supplierId,
    supplier: row.supplier,
    status: row.status,
    paymentStatus: row.paymentStatus,
    purchaseDate: row.purchaseDate,
    expectedDate: row.expectedDate,
    orderedAt: row.orderedAt,
    receivedAt: row.receivedAt,
    cancelledAt: row.cancelledAt,
    cancelReason: row.cancelReason,
    subtotal: Number(row.subtotal),
    totalAmount: Number(row.totalAmount),
    paidAmount: Number(row.paidAmount),
    remainingAmount: Number(row.remainingAmount),
    notes: row.notes,
    creator: row.creator,
    updater: row.updater,
    items,
    receipts,
    payments,
    totalOrderedQuantity,
    totalReceivedQuantity,
    totalRemainingQuantity: Math.max(
      0,
      totalOrderedQuantity - totalReceivedQuantity,
    ),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function isUniqueConstraintErrorOn(error: unknown, fieldHint: string): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; meta?: { target?: unknown } };
  if (e.code !== "P2002") return false;
  const target = JSON.stringify(e.meta?.target ?? "").toLowerCase();
  return target.includes(fieldHint.toLowerCase());
}

export interface PurchaseDashboardSummaryDTO {
  monthlyTotalAmount: number;
  monthlyPurchaseCount: number;
  totalPurchaseCount: number;
  unpaidPurchaseCount: number;
  totalRemainingPayable: number;
  activeSupplierCount: number;
  recentPurchases: Array<{
    id: string;
    purchaseNumber: string;
    supplierName: string;
    status: PurchaseStatusValue;
    paymentStatus: PurchasePaymentStatusValue;
    totalAmount: number;
    paidAmount: number;
    remainingAmount: number;
    purchaseDate: Date;
    itemCount: number;
  }>;
}

export async function getPurchaseDashboardSummary(): Promise<PurchaseDashboardSummaryDTO> {
  if (!isBakeryDatabaseConfigured()) {
    return {
      monthlyTotalAmount: 0,
      monthlyPurchaseCount: 0,
      totalPurchaseCount: 0,
      unpaidPurchaseCount: 0,
      totalRemainingPayable: 0,
      activeSupplierCount: 0,
      recentPurchases: [],
    };
  }

  const db = getBakeryPrisma();
  const todayJakarta = formatJakartaDate();
  const monthStartStr = `${todayJakarta.slice(0, 7)}-01`;
  const monthRange = jakartaDateRangeToUtc(monthStartStr, todayJakarta);

  const [
    monthlyAgg,
    totalPurchaseCount,
    unpaidAgg,
    activeSupplierCount,
    recentRows,
  ] = await Promise.all([
    db.purchase.aggregate({
      where: {
        status: { not: "CANCELLED" },
        purchaseDate: { gte: monthRange.gte, lte: monthRange.lte },
      },
      _sum: { totalAmount: true },
      _count: { id: true },
    }),
    db.purchase.count({
      where: { status: { not: "CANCELLED" } },
    }),
    db.purchase.aggregate({
      where: {
        status: { not: "CANCELLED" },
        paymentStatus: { in: ["UNPAID", "PARTIALLY_PAID"] },
      },
      _sum: { remainingAmount: true },
      _count: { id: true },
    }),
    db.supplier.count({ where: { isActive: true } }),
    db.purchase.findMany({
      orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
      take: 5,
      select: {
        id: true,
        purchaseNumber: true,
        status: true,
        paymentStatus: true,
        totalAmount: true,
        paidAmount: true,
        remainingAmount: true,
        purchaseDate: true,
        supplier: { select: { name: true } },
        _count: { select: { items: true } },
      },
    }),
  ]);

  return {
    monthlyTotalAmount: roundMoney(Number(monthlyAgg._sum.totalAmount ?? 0)),
    monthlyPurchaseCount: monthlyAgg._count.id,
    totalPurchaseCount,
    unpaidPurchaseCount: unpaidAgg._count.id,
    totalRemainingPayable: roundMoney(
      Number(unpaidAgg._sum.remainingAmount ?? 0),
    ),
    activeSupplierCount,
    recentPurchases: recentRows.map((row) => ({
      id: row.id,
      purchaseNumber: row.purchaseNumber,
      supplierName: row.supplier.name,
      status: row.status,
      paymentStatus: row.paymentStatus,
      totalAmount: Number(row.totalAmount),
      paidAmount: Number(row.paidAmount),
      remainingAmount: Number(row.remainingAmount),
      purchaseDate: row.purchaseDate,
      itemCount: row._count.items,
    })),
  };
}

export async function listPurchases(query: ListPurchasesQuery) {
  const {
    q,
    supplierId,
    status,
    paymentStatus,
    startDate,
    endDate,
    page,
    pageSize,
  } = query;
  const skip = (page - 1) * pageSize;

  if (startDate && endDate && startDate > endDate) {
    throw ApiError.badRequest(
      "Tanggal mulai tidak boleh lebih besar dari tanggal akhir.",
    );
  }

  if (!isBakeryDatabaseConfigured()) {
    return {
      purchases: [] as PurchaseDTO[],
      meta: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        summary: await getPurchaseDashboardSummary(),
        bakeryDatabaseReady: false,
      },
    };
  }

  const db = getBakeryPrisma();
  const dateFilter: BakeryPrisma.DateTimeFilter | undefined =
    startDate && endDate
      ? jakartaDateRangeToUtc(startDate, endDate)
      : startDate
        ? { gte: new Date(`${startDate}T00:00:00.000+07:00`) }
        : endDate
          ? { lte: new Date(`${endDate}T23:59:59.999+07:00`) }
          : undefined;

  const where: BakeryPrisma.PurchaseWhereInput = {
    ...(supplierId ? { supplierId } : {}),
    ...(status ? { status } : {}),
    ...(paymentStatus ? { paymentStatus } : {}),
    ...(dateFilter ? { purchaseDate: dateFilter } : {}),
    ...(q
      ? {
          OR: [
            { purchaseNumber: { contains: q, mode: "insensitive" } },
            { supplier: { name: { contains: q, mode: "insensitive" } } },
            { notes: { contains: q, mode: "insensitive" } },
            {
              items: {
                some: {
                  OR: [
                    { productName: { contains: q, mode: "insensitive" } },
                    { productSku: { contains: q, mode: "insensitive" } },
                  ],
                },
              },
            },
          ],
        }
      : {}),
  };

  const [rows, total, summary] = await Promise.all([
    db.purchase.findMany({
      where,
      include: purchaseDetailInclude,
      orderBy: [{ purchaseDate: "desc" }, { createdAt: "desc" }],
      skip,
      take: pageSize,
    }),
    db.purchase.count({ where }),
    getPurchaseDashboardSummary(),
  ]);

  return {
    purchases: rows.map(mapPurchase),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      summary,
      bakeryDatabaseReady: true,
    },
  };
}

export async function getPurchaseById(id: string): Promise<PurchaseDTO> {
  const db = requireBakeryPrisma("detail pembelian");
  const row = await db.purchase.findUnique({
    where: { id },
    include: purchaseDetailInclude,
  });

  if (!row) {
    throw ApiError.notFound("Transaksi pembelian tidak ditemukan.");
  }

  return mapPurchase(row);
}

export async function createPurchase(
  input: CreatePurchaseInput,
  actorId: string,
): Promise<{ purchase: PurchaseDTO; replayed: boolean }> {
  const db = requireBakeryPrisma("pembuatan pembelian");

  if (input.idempotencyKey) {
    const existing = await db.purchase.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: purchaseDetailInclude,
    });
    if (existing) {
      return { purchase: mapPurchase(existing), replayed: true };
    }
  }

  const supplier = await db.supplier.findUnique({
    where: { id: input.supplierId },
    select: { id: true, name: true, isActive: true },
  });

  if (!supplier) {
    throw ApiError.notFound("Supplier yang dipilih tidak ditemukan.");
  }

  if (!supplier.isActive) {
    throw ApiError.badRequest(
      `Supplier "${supplier.name}" sedang nonaktif dan tidak dapat digunakan untuk pembelian baru.`,
    );
  }

  const productIds = input.items.map((item) => item.productId);
  const products = await db.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, sku: true, name: true, unit: true, isActive: true },
  });

  const productMap = new Map(products.map((p) => [p.id, p]));
  for (const item of input.items) {
    const prod = productMap.get(item.productId);
    if (!prod) {
      throw ApiError.notFound(
        `Produk dengan ID "${item.productId}" tidak ditemukan.`,
      );
    }
  }

  const preparedItems = input.items.map((item) => {
    const prod = productMap.get(item.productId)!;
    const unitCost = roundMoney(item.unitCost);
    const subtotal = roundMoney(unitCost * item.orderedQuantity);
    return {
      productId: prod.id,
      productSku: prod.sku,
      productName: prod.name,
      unit: prod.unit,
      orderedQuantity: item.orderedQuantity,
      unitCost,
      subtotal,
      notes: item.notes,
    };
  });

  const subtotal = roundMoney(
    preparedItems.reduce((sum, item) => sum + item.subtotal, 0),
  );
  const totalAmount = subtotal;
  const purchaseDate = parseInputDate(input.purchaseDate, true)!;
  const expectedDate = parseInputDate(input.expectedDate, false);
  const now = new Date();

  try {
    const created = await db.$transaction(async (tx) => {
      if (input.idempotencyKey) {
        const replay = await tx.purchase.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          include: purchaseDetailInclude,
        });
        if (replay) {
          return { row: replay, replayed: true };
        }
      }

      const purchase = await tx.purchase.create({
        data: {
          purchaseNumber: generateDocumentNumber("PO"),
          idempotencyKey: input.idempotencyKey ?? null,
          supplierId: supplier.id,
          status: input.status,
          paymentStatus: "UNPAID",
          purchaseDate,
          expectedDate,
          orderedAt: input.status === "ORDERED" ? now : null,
          subtotal,
          totalAmount,
          paidAmount: 0,
          remainingAmount: totalAmount,
          notes: input.notes,
          createdBy: actorId,
          items: {
            create: preparedItems,
          },
        },
        include: purchaseDetailInclude,
      });

      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: "CREATE_PURCHASE",
          entity: "purchase",
          entityId: purchase.id,
          description: `Membuat pembelian ${purchase.purchaseNumber} ke supplier "${supplier.name}" (${preparedItems.length} produk, total Rp ${totalAmount.toLocaleString("id-ID")}, status ${purchase.status})`,
        },
      });

      return { row: purchase, replayed: false };
    }, TX_OPTIONS);

    return {
      purchase: mapPurchase(created.row),
      replayed: created.replayed,
    };
  } catch (error) {
    if (
      input.idempotencyKey &&
      isUniqueConstraintErrorOn(error, "idempotency_key")
    ) {
      const existing = await db.purchase.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: purchaseDetailInclude,
      });
      if (existing) {
        return { purchase: mapPurchase(existing), replayed: true };
      }
    }
    throw error;
  }
}

export async function updatePurchase(
  id: string,
  input: UpdatePurchaseInput,
  actorId: string,
): Promise<PurchaseDTO> {
  const db = requireBakeryPrisma("pembaruan pembelian");

  const existing = await db.purchase.findUnique({
    where: { id },
    include: {
      receipts: { select: { id: true } },
      payments: { select: { id: true } },
    },
  });

  if (!existing) {
    throw ApiError.notFound("Transaksi pembelian tidak ditemukan.");
  }

  if (existing.status !== "DRAFT" && existing.status !== "ORDERED") {
    throw ApiError.badRequest(
      `Pembelian dengan status ${existing.status} tidak dapat diubah lagi.`,
    );
  }

  if (existing.receipts.length > 0) {
    throw ApiError.badRequest(
      "Pembelian yang sudah memiliki penerimaan barang tidak dapat diubah itemnya.",
    );
  }

  const supplier = await db.supplier.findUnique({
    where: { id: input.supplierId },
    select: { id: true, name: true, isActive: true },
  });

  if (!supplier) {
    throw ApiError.notFound("Supplier yang dipilih tidak ditemukan.");
  }

  if (!supplier.isActive && supplier.id !== existing.supplierId) {
    throw ApiError.badRequest(
      `Supplier "${supplier.name}" sedang nonaktif dan tidak dapat dipilih.`,
    );
  }

  const productIds = input.items.map((item) => item.productId);
  const products = await db.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, sku: true, name: true, unit: true },
  });
  const productMap = new Map(products.map((p) => [p.id, p]));
  for (const item of input.items) {
    if (!productMap.has(item.productId)) {
      throw ApiError.notFound(
        `Produk dengan ID "${item.productId}" tidak ditemukan.`,
      );
    }
  }

  const preparedItems = input.items.map((item) => {
    const prod = productMap.get(item.productId)!;
    const unitCost = roundMoney(item.unitCost);
    const subtotal = roundMoney(unitCost * item.orderedQuantity);
    return {
      productId: prod.id,
      productSku: prod.sku,
      productName: prod.name,
      unit: prod.unit,
      orderedQuantity: item.orderedQuantity,
      unitCost,
      subtotal,
      notes: item.notes,
    };
  });

  const subtotal = roundMoney(
    preparedItems.reduce((sum, item) => sum + item.subtotal, 0),
  );
  const totalAmount = subtotal;
  const currentPaid = Number(existing.paidAmount);

  if (totalAmount < currentPaid) {
    throw ApiError.badRequest(
      `Total pembelian baru (Rp ${totalAmount.toLocaleString("id-ID")}) tidak boleh lebih kecil dari jumlah yang sudah dibayar (Rp ${currentPaid.toLocaleString("id-ID")}).`,
    );
  }

  const remainingAmount = roundMoney(totalAmount - currentPaid);
  const paymentStatus: PurchasePaymentStatusValue =
    currentPaid <= 0
      ? "UNPAID"
      : remainingAmount <= 0
        ? "PAID"
        : "PARTIALLY_PAID";

  const purchaseDate = parseInputDate(input.purchaseDate, false) ?? existing.purchaseDate;
  const expectedDate = parseInputDate(input.expectedDate, false);

  const updated = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "purchases" WHERE id = ${id} FOR UPDATE`;

    const latest = await tx.purchase.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!latest || (latest.status !== "DRAFT" && latest.status !== "ORDERED")) {
      throw ApiError.badRequest(
        "Status pembelian sudah berubah sehingga tidak dapat diedit.",
      );
    }

    await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });

    const purchase = await tx.purchase.update({
      where: { id },
      data: {
        supplierId: supplier.id,
        purchaseDate,
        expectedDate,
        subtotal,
        totalAmount,
        remainingAmount,
        paymentStatus,
        notes: input.notes,
        updatedBy: actorId,
        items: {
          create: preparedItems,
        },
      },
      include: purchaseDetailInclude,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "UPDATE_PURCHASE",
        entity: "purchase",
        entityId: purchase.id,
        description: `Memperbarui pembelian ${purchase.purchaseNumber} (supplier "${supplier.name}", ${preparedItems.length} produk, total Rp ${totalAmount.toLocaleString("id-ID")})`,
      },
    });

    return purchase;
  }, TX_OPTIONS);

  return mapPurchase(updated);
}

export async function updatePurchaseStatus(
  id: string,
  input: UpdatePurchaseStatusInput,
  actorId: string,
): Promise<PurchaseDTO> {
  const db = requireBakeryPrisma("pembaruan status pembelian");

  const updated = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "purchases" WHERE id = ${id} FOR UPDATE`;

    const existing = await tx.purchase.findUnique({
      where: { id },
      include: {
        receipts: { select: { id: true } },
        payments: { select: { id: true } },
      },
    });

    if (!existing) {
      throw ApiError.notFound("Transaksi pembelian tidak ditemukan.");
    }

    if (input.status === "ORDERED") {
      if (existing.status !== "DRAFT") {
        throw ApiError.badRequest(
          `Hanya pembelian berstatus DRAFT yang dapat diproses menjadi ORDERED (status saat ini: ${existing.status}).`,
        );
      }

      const purchase = await tx.purchase.update({
        where: { id },
        data: {
          status: "ORDERED",
          orderedAt: new Date(),
          updatedBy: actorId,
        },
        include: purchaseDetailInclude,
      });

      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: "UPDATE_PURCHASE",
          entity: "purchase",
          entityId: purchase.id,
          description: `Mengubah status pembelian ${purchase.purchaseNumber} dari DRAFT menjadi ORDERED`,
        },
      });

      return purchase;
    }

    // CANCELLED
    if (existing.status === "CANCELLED") {
      throw ApiError.badRequest("Pembelian ini sudah berstatus CANCELLED.");
    }

    if (
      existing.status === "RECEIVED" ||
      existing.status === "PARTIALLY_RECEIVED" ||
      existing.receipts.length > 0
    ) {
      throw ApiError.badRequest(
        "Pembelian yang sudah menerima barang (sebagian atau penuh) tidak dapat dibatalkan.",
      );
    }

    if (existing.payments.length > 0 || Number(existing.paidAmount) > 0) {
      throw ApiError.badRequest(
        "Pembelian yang sudah memiliki pencatatan pembayaran tidak dapat dibatalkan.",
      );
    }

    const purchase = await tx.purchase.update({
      where: { id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelReason: input.cancelReason,
        updatedBy: actorId,
      },
      include: purchaseDetailInclude,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "CANCEL_PURCHASE",
        entity: "purchase",
        entityId: purchase.id,
        description: `Membatalkan pembelian ${purchase.purchaseNumber} (alasan: ${input.cancelReason ?? "-"})`,
      },
    });

    return purchase;
  }, TX_OPTIONS);

  return mapPurchase(updated);
}

export async function receivePurchaseGoods(
  purchaseId: string,
  input: ReceivePurchaseInput,
  actorId: string,
): Promise<{
  purchase: PurchaseDTO;
  receipt: PurchaseReceiptDTO;
  replayed: boolean;
}> {
  const db = requireBakeryPrisma("penerimaan barang pembelian");

  if (input.idempotencyKey) {
    const existingReceipt = await db.purchaseReceipt.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true, purchaseId: true },
    });
    if (existingReceipt) {
      if (existingReceipt.purchaseId !== purchaseId) {
        throw ApiError.conflict(
          "Idempotency key penerimaan sudah digunakan untuk pembelian lain.",
        );
      }
      const purchase = await getPurchaseById(purchaseId);
      const receipt = purchase.receipts.find(
        (r) => r.id === existingReceipt.id,
      );
      if (receipt) {
        return { purchase, receipt, replayed: true };
      }
    }
  }

  const receivedAt = parseInputDate(input.receivedAt, true)!;

  try {
    const txOutcome = await db.$transaction(async (tx) => {
      // Kunci baris pembelian agar penerimaan paralel tidak pernah menggandakan stok!
      await tx.$queryRaw`SELECT id FROM "purchases" WHERE id = ${purchaseId} FOR UPDATE`;

      // Cek ulang idempotencyKey di dalam transaksi setelah lock diperoleh
      if (input.idempotencyKey) {
        const replayReceipt = await tx.purchaseReceipt.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          select: { id: true, purchaseId: true },
        });
        if (replayReceipt) {
          if (replayReceipt.purchaseId !== purchaseId) {
            throw ApiError.conflict(
              "Idempotency key penerimaan sudah digunakan untuk pembelian lain.",
            );
          }
          return { receiptId: replayReceipt.id, replayed: true };
        }
      }

      const purchase = await tx.purchase.findUnique({
        where: { id: purchaseId },
        include: {
          supplier: { select: { id: true, name: true } },
          items: true,
        },
      });

      if (!purchase) {
        throw ApiError.notFound("Transaksi pembelian tidak ditemukan.");
      }

      if (purchase.status === "DRAFT") {
        throw ApiError.badRequest(
          "Pembelian berstatus DRAFT tidak dapat diterima. Ubah status menjadi ORDERED terlebih dahulu.",
        );
      }

      if (purchase.status === "CANCELLED") {
        throw ApiError.badRequest(
          "Pembelian yang sudah dibatalkan (CANCELLED) tidak dapat diterima dan tidak boleh menambah stok.",
        );
      }

      if (purchase.status === "RECEIVED") {
        throw ApiError.conflict(
          "Seluruh barang pada pembelian ini sudah berstatus RECEIVED dan tidak dapat diterima dua kali.",
        );
      }

      const purchaseItemMap = new Map(purchase.items.map((i) => [i.id, i]));
      const involvedProductIds: string[] = [];

      for (const reqItem of input.items) {
        const pi = purchaseItemMap.get(reqItem.purchaseItemId);
        if (!pi) {
          throw ApiError.badRequest(
            `Item pembelian "${reqItem.purchaseItemId}" tidak termasuk dalam pembelian ${purchase.purchaseNumber}.`,
          );
        }
        const remaining = pi.orderedQuantity - pi.receivedQuantity;
        if (remaining <= 0) {
          throw ApiError.badRequest(
            `Produk "${pi.productName}" sudah diterima penuh (${pi.receivedQuantity}/${pi.orderedQuantity}).`,
          );
        }
        if (reqItem.quantityReceived > remaining) {
          throw ApiError.badRequest(
            `Jumlah diterima untuk "${pi.productName}" (${reqItem.quantityReceived}) melebihi sisa pesanan (${remaining} ${pi.unit}).`,
          );
        }
        involvedProductIds.push(pi.productId);
      }

      // Kunci seluruh baris produk terlibat dalam 1 query batch terurut (anti deadlock + hemat latency)
      const sortedProductIds = Array.from(new Set(involvedProductIds)).sort();
      const lockedRows = await tx.$queryRaw<
        Array<{ id: string; stock: number }>
      >`
        SELECT id, stock FROM "products"
        WHERE id = ANY(${sortedProductIds}::text[])
        ORDER BY id
        FOR UPDATE
      `;
      const lockedProducts = new Map<string, number>(
        lockedRows.map((row) => [row.id, row.stock]),
      );
      for (const pid of sortedProductIds) {
        if (!lockedProducts.has(pid)) {
          throw ApiError.notFound(
            `Produk dengan ID "${pid}" tidak ditemukan saat memperbarui stok.`,
          );
        }
      }

      const receiptNumber = generateDocumentNumber("GRN");
      const receipt = await tx.purchaseReceipt.create({
        data: {
          receiptNumber,
          idempotencyKey: input.idempotencyKey ?? null,
          purchaseId: purchase.id,
          receivedAt,
          receivedBy: actorId,
          notes: input.notes,
        },
        select: { id: true, receiptNumber: true },
      });

      let totalQtyThisReceipt = 0;

      for (const reqItem of input.items) {
        const pi = purchaseItemMap.get(reqItem.purchaseItemId)!;
        const stockBefore = lockedProducts.get(pi.productId)!;
        const stockAfter = stockBefore + reqItem.quantityReceived;
        if (stockAfter < 0) {
          throw ApiError.badRequest("Perhitungan stok tidak valid (negatif).");
        }
        lockedProducts.set(pi.productId, stockAfter);
        totalQtyThisReceipt += reqItem.quantityReceived;

        await tx.product.update({
          where: { id: pi.productId },
          data: { stock: stockAfter },
        });

        await tx.purchaseItem.update({
          where: { id: pi.id },
          data: {
            receivedQuantity: pi.receivedQuantity + reqItem.quantityReceived,
          },
        });

        await tx.purchaseReceiptItem.create({
          data: {
            receiptId: receipt.id,
            purchaseItemId: pi.id,
            productId: pi.productId,
            productSku: pi.productSku,
            productName: pi.productName,
            unit: pi.unit,
            quantityReceived: reqItem.quantityReceived,
            unitCost: pi.unitCost,
            stockBefore,
            stockAfter,
          },
        });

        await tx.stockMovement.create({
          data: {
            productId: pi.productId,
            supplierId: purchase.supplierId,
            type: "IN",
            quantity: reqItem.quantityReceived,
            stockBefore,
            stockAfter,
            unitCost: pi.unitCost,
            referenceType: "PURCHASE_RECEIPT",
            referenceId: receipt.id,
            notes:
              input.notes ??
              `Penerimaan barang ${receiptNumber} dari pembelian ${purchase.purchaseNumber} (${purchase.supplier.name})`,
            createdBy: actorId,
          },
        });
      }

      // Evaluasi apakah seluruh item sudah diterima penuh atau masih parsial
      const updatedItems = await tx.purchaseItem.findMany({
        where: { purchaseId: purchase.id },
        select: { orderedQuantity: true, receivedQuantity: true },
      });

      const allFullyReceived =
        updatedItems.length > 0 &&
        updatedItems.every((i) => i.receivedQuantity >= i.orderedQuantity);
      const nextStatus: PurchaseStatusValue = allFullyReceived
        ? "RECEIVED"
        : "PARTIALLY_RECEIVED";

      // Penting: paymentStatus TIDAK diubah otomatis menjadi PAID saat penerimaan barang!
      await tx.purchase.update({
        where: { id: purchase.id },
        data: {
          status: nextStatus,
          receivedAt: allFullyReceived ? receivedAt : purchase.receivedAt,
          updatedBy: actorId,
        },
        select: { id: true },
      });

      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: "RECEIVE_PURCHASE",
          entity: "purchase",
          entityId: purchase.id,
          description: `Menerima barang ${receiptNumber} untuk pembelian ${purchase.purchaseNumber} (${totalQtyThisReceipt} unit, status -> ${nextStatus})`,
        },
      });

      return { receiptId: receipt.id, replayed: false };
    }, TX_OPTIONS);

    const purchase = await getPurchaseById(purchaseId);
    const receipt = purchase.receipts.find((r) => r.id === txOutcome.receiptId)!;
    return { purchase, receipt, replayed: txOutcome.replayed };
  } catch (error) {
    if (
      input.idempotencyKey &&
      isUniqueConstraintErrorOn(error, "idempotency_key")
    ) {
      const existingReceipt = await db.purchaseReceipt.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { id: true, purchaseId: true },
      });
      if (existingReceipt && existingReceipt.purchaseId === purchaseId) {
        const purchase = await getPurchaseById(purchaseId);
        const receipt = purchase.receipts.find(
          (r) => r.id === existingReceipt.id,
        );
        if (receipt) {
          return { purchase, receipt, replayed: true };
        }
      }
    }
    throw error;
  }
}

export async function recordPurchasePayment(
  purchaseId: string,
  input: RecordPurchasePaymentInput,
  actorId: string,
): Promise<{
  purchase: PurchaseDTO;
  payment: PurchasePaymentDTO;
  replayed: boolean;
}> {
  const db = requireBakeryPrisma("pencatatan pembayaran pembelian");

  if (input.idempotencyKey) {
    const existingPay = await db.purchasePayment.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true, purchaseId: true },
    });
    if (existingPay) {
      if (existingPay.purchaseId !== purchaseId) {
        throw ApiError.conflict(
          "Idempotency key pembayaran sudah digunakan untuk pembelian lain.",
        );
      }
      const purchase = await getPurchaseById(purchaseId);
      const payment = purchase.payments.find((p) => p.id === existingPay.id);
      if (payment) {
        return { purchase, payment, replayed: true };
      }
    }
  }

  const paidAt = parseInputDate(input.paidAt, true)!;
  const amount = roundMoney(input.amount);

  try {
    const txOutcome = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "purchases" WHERE id = ${purchaseId} FOR UPDATE`;

      if (input.idempotencyKey) {
        const replayPay = await tx.purchasePayment.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          select: { id: true, purchaseId: true },
        });
        if (replayPay) {
          if (replayPay.purchaseId !== purchaseId) {
            throw ApiError.conflict(
              "Idempotency key pembayaran sudah digunakan untuk pembelian lain.",
            );
          }
          return { paymentId: replayPay.id, replayed: true };
        }
      }

      const purchase = await tx.purchase.findUnique({
        where: { id: purchaseId },
        include: { supplier: { select: { name: true } } },
      });

      if (!purchase) {
        throw ApiError.notFound("Transaksi pembelian tidak ditemukan.");
      }

      if (purchase.status === "CANCELLED") {
        throw ApiError.badRequest(
          "Pembayaran tidak dapat dicatat untuk pembelian yang sudah dibatalkan (CANCELLED).",
        );
      }

      const totalAmount = Number(purchase.totalAmount);
      const currentPaid = Number(purchase.paidAmount);
      const currentRemaining = roundMoney(totalAmount - currentPaid);

      if (purchase.paymentStatus === "PAID" || currentRemaining <= 0) {
        throw ApiError.badRequest(
          `Pembelian ${purchase.purchaseNumber} sudah berstatus LUNAS.`,
        );
      }

      if (amount > currentRemaining) {
        throw ApiError.badRequest(
          `Nominal pembayaran (Rp ${amount.toLocaleString("id-ID")}) melebihi sisa tagihan (Rp ${currentRemaining.toLocaleString("id-ID")}).`,
        );
      }

      const paymentNumber = generateDocumentNumber("PPY");
      const createdPay = await tx.purchasePayment.create({
        data: {
          paymentNumber,
          idempotencyKey: input.idempotencyKey ?? null,
          purchaseId: purchase.id,
          amount,
          method: input.method,
          paidAt,
          referenceNumber: input.referenceNumber,
          notes: input.notes,
          createdBy: actorId,
        },
        select: { id: true, paymentNumber: true },
      });

      const nextPaid = roundMoney(currentPaid + amount);
      const nextRemaining = Math.max(0, roundMoney(totalAmount - nextPaid));
      const nextPaymentStatus: PurchasePaymentStatusValue =
        nextRemaining <= 0 ? "PAID" : "PARTIALLY_PAID";

      await tx.purchase.update({
        where: { id: purchase.id },
        data: {
          paidAmount: nextPaid,
          remainingAmount: nextRemaining,
          paymentStatus: nextPaymentStatus,
          updatedBy: actorId,
        },
        select: { id: true },
      });

      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: "RECORD_PURCHASE_PAYMENT",
          entity: "purchase",
          entityId: purchase.id,
          description: `Mencatat pembayaran ${paymentNumber} sebesar Rp ${amount.toLocaleString("id-ID")} (${input.method}) untuk pembelian ${purchase.purchaseNumber} (status pembayaran -> ${nextPaymentStatus})`,
        },
      });

      return { paymentId: createdPay.id, replayed: false };
    }, TX_OPTIONS);

    const purchase = await getPurchaseById(purchaseId);
    const payment = purchase.payments.find((p) => p.id === txOutcome.paymentId)!;
    return { purchase, payment, replayed: txOutcome.replayed };
  } catch (error) {
    if (
      input.idempotencyKey &&
      isUniqueConstraintErrorOn(error, "idempotency_key")
    ) {
      const existingPay = await db.purchasePayment.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { id: true, purchaseId: true },
      });
      if (existingPay && existingPay.purchaseId === purchaseId) {
        const purchase = await getPurchaseById(purchaseId);
        const payment = purchase.payments.find((p) => p.id === existingPay.id);
        if (payment) {
          return { purchase, payment, replayed: true };
        }
      }
    }
    throw error;
  }
}
