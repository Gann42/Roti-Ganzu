import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";
import type { UserRole } from "../../types/auth.js";
import { ApiError } from "../../utils/api-error.js";
import {
  jakartaDateBoundsToUtc,
  jakartaStartOfTodayUtc,
} from "../../utils/jakarta-time.js";
import type {
  ListInventoryProductsQuery,
  ListMovementsQuery,
  StockAdjustmentInput,
  StockInInput,
  StockOutInput,
  StockWasteInput,
} from "./inventory.schema.js";

export interface InventoryProductDTO {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  unit: string;
  stock: number;
  minStock: number;
  stockState: "OUT" | "LOW" | "HEALTHY";
  isActive: boolean;
  imageUrl: string | null;
  sellingPrice: number;
  costPrice: number | null;
  category: {
    id: string;
    name: string;
  };
  supplier: {
    id: string;
    name: string;
  } | null;
  updatedAt: Date;
}

export interface StockMovementDTO {
  id: string;
  productId: string;
  product: {
    id: string;
    sku: string;
    name: string;
    unit: string;
    imageUrl: string | null;
    category: {
      id: string;
      name: string;
    };
  };
  supplierId: string | null;
  supplier: {
    id: string;
    name: string;
  } | null;
  type: "IN" | "OUT" | "ADJUSTMENT" | "WASTE" | "VOID_RETURN";
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  delta: number;
  unitCost: number | null;
  referenceType: string | null;
  referenceId: string | null;
  notes: string | null;
  creator: {
    id: string;
    name: string;
    role: string;
  };
  createdAt: Date;
}

interface LockedProductRow {
  id: string;
  sku: string;
  name: string;
  unit: string;
  stock: number;
  min_stock: number;
  cost_price: string;
  supplier_id: string | null;
}

const movementInclude = {
  product: {
    select: {
      id: true,
      sku: true,
      name: true,
      unit: true,
      imageUrl: true,
      category: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
  supplier: {
    select: {
      id: true,
      name: true,
    },
  },
  creator: {
    select: {
      id: true,
      name: true,
      role: true,
    },
  },
} as const;

type MovementWithRelations = BakeryPrisma.StockMovementGetPayload<{
  include: typeof movementInclude;
}>;

function resolveStockState(stock: number, minStock: number): "OUT" | "LOW" | "HEALTHY" {
  if (stock <= 0) return "OUT";
  if (stock <= minStock) return "LOW";
  return "HEALTHY";
}

function mapMovement(
  row: MovementWithRelations,
  viewerRole: UserRole,
): StockMovementDTO {
  const isAdmin = viewerRole === "ADMIN";
  return {
    id: row.id,
    productId: row.productId,
    product: row.product,
    supplierId: isAdmin ? row.supplierId : null,
    supplier: isAdmin ? row.supplier : null,
    type: row.type,
    quantity: row.quantity,
    stockBefore: row.stockBefore,
    stockAfter: row.stockAfter,
    delta: row.stockAfter - row.stockBefore,
    unitCost:
      isAdmin && row.unitCost !== null ? Number(row.unitCost) : null,
    referenceType: row.referenceType,
    referenceId: row.referenceId,
    notes: row.notes,
    creator: row.creator,
    createdAt: row.createdAt,
  };
}

async function lockProductForUpdate(
  tx: BakeryPrisma.TransactionClient,
  productId: string,
): Promise<LockedProductRow> {
  const rows = await tx.$queryRaw<LockedProductRow[]>`
    SELECT id, sku, name, unit, stock, min_stock, cost_price::text AS cost_price, supplier_id
    FROM products
    WHERE id = ${productId}
    FOR UPDATE
  `;

  const locked = rows[0];
  if (!locked) {
    throw ApiError.notFound("Produk tidak ditemukan.");
  }

  return locked;
}

export async function listInventoryProducts(
  query: ListInventoryProductsQuery,
  viewerRole: UserRole,
) {
  const { q, categoryId, alertOnly, stockStatus, page, pageSize } = query;
  const skip = (page - 1) * pageSize;

  if (!isBakeryDatabaseConfigured()) {
    return {
      products: [] as InventoryProductDTO[],
      alerts: [] as InventoryProductDTO[],
      meta: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        summary: {
          totalProducts: 0,
          totalStockUnits: 0,
          healthyProducts: 0,
          lowStockProducts: 0,
          outOfStockProducts: 0,
          movementsToday: 0,
        },
        bakeryDatabaseReady: false,
      },
    };
  }

  const db = getBakeryPrisma();
  const isCashier = viewerRole === "CASHIER";
  const cashierProductScope: BakeryPrisma.ProductWhereInput = isCashier
    ? { isActive: true, productType: "FINISHED_GOOD" }
    : {};

  const baseWhere: BakeryPrisma.ProductWhereInput = {
    ...cashierProductScope,
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { sku: { contains: q, mode: "insensitive" } },
            { barcode: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(categoryId ? { categoryId } : {}),
  };

  const startToday = jakartaStartOfTodayUtc();

  const [allMatching, summaryRows, movementsToday] = await Promise.all([
    db.product.findMany({
      where: baseWhere,
      include: {
        category: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true } },
      },
      orderBy: [{ stock: "asc" }, { name: "asc" }],
    }),
    db.product.findMany({
      where: cashierProductScope,
      include: {
        category: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true } },
      },
      orderBy: [{ stock: "asc" }, { name: "asc" }],
    }),
    db.stockMovement.count({
      where: {
        createdAt: { gte: startToday },
        ...(isCashier ? { product: cashierProductScope } : {}),
      },
    }),
  ]);

  const mapItem = (row: (typeof allMatching)[number]): InventoryProductDTO => ({
    id: row.id,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    unit: row.unit,
    stock: row.stock,
    minStock: row.minStock,
    stockState: resolveStockState(row.stock, row.minStock),
    isActive: row.isActive,
    imageUrl: row.imageUrl,
    sellingPrice: Number(row.sellingPrice),
    costPrice: viewerRole === "ADMIN" ? Number(row.costPrice) : null,
    category: row.category,
    supplier: viewerRole === "ADMIN" ? row.supplier : null,
    updatedAt: row.updatedAt,
  });

  const mappedMatching = allMatching.map(mapItem).filter((item) => {
    if (alertOnly) {
      return item.stockState === "OUT" || item.stockState === "LOW";
    }
    if (stockStatus === "out") return item.stockState === "OUT";
    if (stockStatus === "low") return item.stockState === "LOW";
    if (stockStatus === "healthy") return item.stockState === "HEALTHY";
    return true;
  });

  // Prioritaskan produk stok habis lalu menipis di atas agar cepat terlihat.
  const stateRank = { OUT: 0, LOW: 1, HEALTHY: 2 } as const;
  mappedMatching.sort((a, b) => {
    if (stateRank[a.stockState] !== stateRank[b.stockState]) {
      return stateRank[a.stockState] - stateRank[b.stockState];
    }
    if (a.stock !== b.stock) return a.stock - b.stock;
    return a.name.localeCompare(b.name);
  });

  const total = mappedMatching.length;
  const paginated = mappedMatching.slice(skip, skip + pageSize);

  const mappedAll = summaryRows.map(mapItem);
  const alerts = mappedAll
    .filter((item) => item.isActive && item.stock <= item.minStock)
    .sort((a, b) => {
      if (stateRank[a.stockState] !== stateRank[b.stockState]) {
        return stateRank[a.stockState] - stateRank[b.stockState];
      }
      return a.stock - b.stock;
    });

  return {
    products: paginated,
    alerts,
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      summary: {
        totalProducts: mappedAll.length,
        totalStockUnits: mappedAll.reduce((sum, item) => sum + item.stock, 0),
        healthyProducts: mappedAll.filter((i) => i.stockState === "HEALTHY")
          .length,
        lowStockProducts: mappedAll.filter((i) => i.stockState === "LOW")
          .length,
        outOfStockProducts: mappedAll.filter((i) => i.stockState === "OUT")
          .length,
        movementsToday,
      },
      bakeryDatabaseReady: true,
    },
  };
}

export async function listStockMovements(
  query: ListMovementsQuery,
  viewerRole: UserRole,
) {
  const { q, productId, type, startDate, endDate, page, pageSize } = query;
  const skip = (page - 1) * pageSize;

  if (startDate && endDate && startDate > endDate) {
    throw ApiError.badRequest(
      "Tanggal mulai tidak boleh lebih besar dari tanggal akhir.",
    );
  }

  if (!isBakeryDatabaseConfigured()) {
    return {
      movements: [] as StockMovementDTO[],
      meta: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        bakeryDatabaseReady: false,
      },
    };
  }

  const db = getBakeryPrisma();

  const createdAtFilter = jakartaDateBoundsToUtc(startDate, endDate);

  const where: BakeryPrisma.StockMovementWhereInput = {
    ...(productId ? { productId } : {}),
    ...(type ? { type } : {}),
    ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
    ...(viewerRole === "CASHIER"
      ? {
          product: {
            isActive: true,
            productType: "FINISHED_GOOD",
          },
        }
      : {}),
    ...(q
      ? {
          OR: [
            { notes: { contains: q, mode: "insensitive" } },
            { product: { name: { contains: q, mode: "insensitive" } } },
            { product: { sku: { contains: q, mode: "insensitive" } } },
            { product: { barcode: { contains: q, mode: "insensitive" } } },
            { creator: { name: { contains: q, mode: "insensitive" } } },
            ...(viewerRole === "ADMIN"
              ? [{ supplier: { name: { contains: q, mode: "insensitive" as const } } }]
              : []),
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    db.stockMovement.findMany({
      where,
      include: movementInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: pageSize,
    }),
    db.stockMovement.count({ where }),
  ]);

  return {
    movements: rows.map((row) => mapMovement(row, viewerRole)),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      bakeryDatabaseReady: true,
    },
  };
}

export async function recordStockIn(
  input: StockInInput,
  actorId: string,
): Promise<StockMovementDTO> {
  const db = requireBakeryPrisma("pencatatan stok masuk");

  if (input.supplierId) {
    const supplier = await db.supplier.findUnique({
      where: { id: input.supplierId },
      select: { id: true, name: true },
    });
    if (!supplier) {
      throw ApiError.badRequest("Supplier yang dipilih tidak ditemukan.");
    }
  }

  const movement = await db.$transaction(async (tx) => {
    const locked = await lockProductForUpdate(tx, input.productId);
    const stockBefore = locked.stock;
    const stockAfter = stockBefore + input.quantity;

    await tx.product.update({
      where: { id: locked.id },
      data: { stock: stockAfter },
    });

    const created = await tx.stockMovement.create({
      data: {
        productId: locked.id,
        supplierId: input.supplierId ?? null,
        type: "IN",
        quantity: input.quantity,
        stockBefore,
        stockAfter,
        unitCost:
          input.unitCost !== undefined && input.unitCost !== null
            ? input.unitCost
            : Number(locked.cost_price),
        referenceType: "MANUAL_STOCK_IN",
        notes: input.notes ?? "Penerimaan stok masuk",
        createdBy: actorId,
      },
      include: movementInclude,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "STOCK_IN",
        entity: "stock_movement",
        entityId: created.id,
        description: `Stok masuk ${locked.name} (+${input.quantity} ${locked.unit}, ${stockBefore} -> ${stockAfter})`,
      },
    });

    return created;
  });

  return mapMovement(movement, "ADMIN");
}

export async function recordStockOut(
  input: StockOutInput,
  actorId: string,
): Promise<StockMovementDTO> {
  const db = requireBakeryPrisma("pencatatan stok keluar");

  const movement = await db.$transaction(async (tx) => {
    const locked = await lockProductForUpdate(tx, input.productId);
    const stockBefore = locked.stock;

    if (input.quantity > stockBefore) {
      throw ApiError.badRequest(
        `Stok "${locked.name}" tidak mencukupi (tersedia ${stockBefore} ${locked.unit}, diminta keluar ${input.quantity} ${locked.unit}).`,
      );
    }

    const stockAfter = stockBefore - input.quantity;

    await tx.product.update({
      where: { id: locked.id },
      data: { stock: stockAfter },
    });

    const created = await tx.stockMovement.create({
      data: {
        productId: locked.id,
        type: "OUT",
        quantity: input.quantity,
        stockBefore,
        stockAfter,
        unitCost: Number(locked.cost_price),
        referenceType: "MANUAL_STOCK_OUT",
        notes: input.notes,
        createdBy: actorId,
      },
      include: movementInclude,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "STOCK_OUT",
        entity: "stock_movement",
        entityId: created.id,
        description: `Stok keluar ${locked.name} (-${input.quantity} ${locked.unit}, ${stockBefore} -> ${stockAfter}): ${input.notes}`,
      },
    });

    return created;
  });

  return mapMovement(movement, "ADMIN");
}

export async function recordStockAdjustment(
  input: StockAdjustmentInput,
  actorId: string,
): Promise<StockMovementDTO> {
  const db = requireBakeryPrisma("penyesuaian stok");

  const movement = await db.$transaction(async (tx) => {
    const locked = await lockProductForUpdate(tx, input.productId);
    const stockBefore = locked.stock;
    const stockAfter = input.newStock;

    if (stockAfter === stockBefore) {
      throw ApiError.badRequest(
        `Jumlah stok baru (${stockAfter}) sama dengan stok saat ini. Tidak ada perubahan yang perlu disimpan.`,
      );
    }

    const quantity = Math.abs(stockAfter - stockBefore);

    await tx.product.update({
      where: { id: locked.id },
      data: { stock: stockAfter },
    });

    const created = await tx.stockMovement.create({
      data: {
        productId: locked.id,
        type: "ADJUSTMENT",
        quantity,
        stockBefore,
        stockAfter,
        unitCost: Number(locked.cost_price),
        referenceType: "STOCK_OPNAME",
        notes: input.notes,
        createdBy: actorId,
      },
      include: movementInclude,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "STOCK_ADJUSTMENT",
        entity: "stock_movement",
        entityId: created.id,
        description: `Penyesuaian stok ${locked.name} (${stockBefore} -> ${stockAfter} ${locked.unit}): ${input.notes}`,
      },
    });

    return created;
  });

  return mapMovement(movement, "ADMIN");
}

export async function recordStockWaste(
  input: StockWasteInput,
  actorId: string,
): Promise<StockMovementDTO> {
  const db = requireBakeryPrisma("pencatatan waste/kedaluwarsa");

  const movement = await db.$transaction(async (tx) => {
    const locked = await lockProductForUpdate(tx, input.productId);
    const stockBefore = locked.stock;

    if (input.quantity > stockBefore) {
      throw ApiError.badRequest(
        `Jumlah waste melebihi stok tersedia untuk "${locked.name}" (tersedia ${stockBefore} ${locked.unit}, dicatat waste ${input.quantity} ${locked.unit}).`,
      );
    }

    const stockAfter = stockBefore - input.quantity;

    await tx.product.update({
      where: { id: locked.id },
      data: { stock: stockAfter },
    });

    const created = await tx.stockMovement.create({
      data: {
        productId: locked.id,
        type: "WASTE",
        quantity: input.quantity,
        stockBefore,
        stockAfter,
        unitCost: Number(locked.cost_price),
        referenceType: "WASTE_EXPIRED",
        notes: input.notes,
        createdBy: actorId,
      },
      include: movementInclude,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "STOCK_WASTE",
        entity: "stock_movement",
        entityId: created.id,
        description: `Waste/kedaluwarsa ${locked.name} (-${input.quantity} ${locked.unit}, ${stockBefore} -> ${stockAfter}): ${input.notes}`,
      },
    });

    return created;
  });

  return mapMovement(movement, "ADMIN");
}

export async function updateProductMinStock(
  productId: string,
  minStock: number,
  actorId: string,
) {
  const db = requireBakeryPrisma("pembaruan batas minimum stok");

  const updated = await db.$transaction(async (tx) => {
    const locked = await lockProductForUpdate(tx, productId);

    const product = await tx.product.update({
      where: { id: locked.id },
      data: { minStock },
      include: {
        category: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true } },
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "UPDATE_MIN_STOCK",
        entity: "product",
        entityId: product.id,
        description: `Mengubah batas minimum stok ${product.name} (${locked.min_stock} -> ${minStock} ${product.unit})`,
      },
    });

    return product;
  });

  return {
    id: updated.id,
    sku: updated.sku,
    barcode: updated.barcode,
    name: updated.name,
    unit: updated.unit,
    stock: updated.stock,
    minStock: updated.minStock,
    stockState: resolveStockState(updated.stock, updated.minStock),
    isActive: updated.isActive,
    imageUrl: updated.imageUrl,
    sellingPrice: Number(updated.sellingPrice),
    costPrice: Number(updated.costPrice),
    category: updated.category,
    supplier: updated.supplier,
    updatedAt: updated.updatedAt,
  };
}
