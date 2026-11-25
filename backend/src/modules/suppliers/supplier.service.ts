import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";
import { ApiError } from "../../utils/api-error.js";
import type {
  CreateSupplierInput,
  ListSuppliersQuery,
  UpdateSupplierInput,
} from "./supplier.schema.js";

export interface SupplierDTO {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  productCount: number;
  stockMovementCount: number;
  purchaseCount: number;
  createdAt: Date;
  updatedAt: Date;
}

function mapSupplier(row: {
  id: string;
  name: string;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { products: number; stockMovements: number; purchases: number };
}): SupplierDTO {
  return {
    id: row.id,
    name: row.name,
    contactPerson: row.contactPerson,
    phone: row.phone,
    email: row.email,
    address: row.address,
    notes: row.notes,
    isActive: row.isActive,
    productCount: row._count.products,
    stockMovementCount: row._count.stockMovements,
    purchaseCount: row._count.purchases,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listSuppliers(query: ListSuppliersQuery) {
  const { q, isActive, page, pageSize } = query;
  const skip = (page - 1) * pageSize;

  if (!isBakeryDatabaseConfigured()) {
    return {
      suppliers: [] as SupplierDTO[],
      meta: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        summary: {
          totalSuppliers: 0,
          activeSuppliers: 0,
          inactiveSuppliers: 0,
          linkedProducts: 0,
        },
        bakeryDatabaseReady: false,
      },
    };
  }

  const db = getBakeryPrisma();
  const where: BakeryPrisma.SupplierWhereInput = {
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { contactPerson: { contains: q, mode: "insensitive" } },
            { phone: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { address: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(isActive !== undefined ? { isActive } : {}),
  };

  const [
    rows,
    total,
    totalSuppliers,
    activeSuppliers,
    inactiveSuppliers,
    linkedProducts,
  ] = await Promise.all([
    db.supplier.findMany({
      where,
      include: {
        _count: {
          select: { products: true, stockMovements: true, purchases: true },
        },
      },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      skip,
      take: pageSize,
    }),
    db.supplier.count({ where }),
    db.supplier.count(),
    db.supplier.count({ where: { isActive: true } }),
    db.supplier.count({ where: { isActive: false } }),
    db.product.count({ where: { supplierId: { not: null } } }),
  ]);

  return {
    suppliers: rows.map(mapSupplier),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      summary: {
        totalSuppliers,
        activeSuppliers,
        inactiveSuppliers,
        linkedProducts,
      },
      bakeryDatabaseReady: true,
    },
  };
}

export async function getSupplierById(id: string): Promise<SupplierDTO> {
  const db = requireBakeryPrisma("detail supplier");

  const supplier = await db.supplier.findUnique({
    where: { id },
    include: {
      _count: {
        select: { products: true, stockMovements: true, purchases: true },
      },
    },
  });

  if (!supplier) {
    throw ApiError.notFound("Supplier tidak ditemukan.");
  }

  return mapSupplier(supplier);
}

export async function createSupplier(
  input: CreateSupplierInput,
  actorId: string,
): Promise<SupplierDTO> {
  const db = requireBakeryPrisma("penambahan supplier");

  const duplicate = await db.supplier.findFirst({
    where: {
      name: { equals: input.name, mode: "insensitive" },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw ApiError.conflict(`Supplier "${input.name}" sudah terdaftar.`);
  }

  const created = await db.$transaction(async (tx) => {
    const supplier = await tx.supplier.create({
      data: {
        name: input.name,
        contactPerson: input.contactPerson,
        phone: input.phone,
        email: input.email,
        address: input.address,
        notes: input.notes,
        isActive: input.isActive,
      },
      include: {
        _count: {
          select: { products: true, stockMovements: true, purchases: true },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "CREATE_SUPPLIER",
        entity: "supplier",
        entityId: supplier.id,
        description: `Menambahkan supplier "${supplier.name}"`,
      },
    });

    return supplier;
  });

  return mapSupplier(created);
}

export async function updateSupplier(
  id: string,
  input: UpdateSupplierInput,
  actorId: string,
): Promise<SupplierDTO> {
  const db = requireBakeryPrisma("pembaruan supplier");

  const existing = await db.supplier.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw ApiError.notFound("Supplier tidak ditemukan.");
  }

  const duplicate = await db.supplier.findFirst({
    where: {
      name: { equals: input.name, mode: "insensitive" },
      id: { not: id },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw ApiError.conflict(`Supplier "${input.name}" sudah digunakan.`);
  }

  const updated = await db.$transaction(async (tx) => {
    const supplier = await tx.supplier.update({
      where: { id },
      data: {
        name: input.name,
        contactPerson: input.contactPerson,
        phone: input.phone,
        email: input.email,
        address: input.address,
        notes: input.notes,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: {
        _count: {
          select: { products: true, stockMovements: true, purchases: true },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "UPDATE_SUPPLIER",
        entity: "supplier",
        entityId: supplier.id,
        description: `Memperbarui data supplier "${supplier.name}"`,
      },
    });

    return supplier;
  });

  return mapSupplier(updated);
}

export async function updateSupplierStatus(
  id: string,
  isActive: boolean,
  actorId: string,
): Promise<SupplierDTO> {
  const db = requireBakeryPrisma("pembaruan status supplier");

  const existing = await db.supplier.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw ApiError.notFound("Supplier tidak ditemukan.");
  }

  const updated = await db.$transaction(async (tx) => {
    const supplier = await tx.supplier.update({
      where: { id },
      data: { isActive },
      include: {
        _count: {
          select: { products: true, stockMovements: true, purchases: true },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: isActive ? "ACTIVATE_SUPPLIER" : "DEACTIVATE_SUPPLIER",
        entity: "supplier",
        entityId: supplier.id,
        description: `${isActive ? "Mengaktifkan" : "Menonaktifkan"} supplier "${supplier.name}"`,
      },
    });

    return supplier;
  });

  return mapSupplier(updated);
}

export async function deleteSupplier(
  id: string,
  actorId: string,
): Promise<SupplierDTO> {
  const db = requireBakeryPrisma("penghapusan supplier");

  const existing = await db.supplier.findUnique({
    where: { id },
    include: {
      _count: {
        select: { products: true, stockMovements: true, purchases: true },
      },
    },
  });

  if (!existing) {
    throw ApiError.notFound("Supplier tidak ditemukan.");
  }

  if (
    existing._count.products > 0 ||
    existing._count.stockMovements > 0 ||
    existing._count.purchases > 0
  ) {
    throw ApiError.conflict(
      `Supplier "${existing.name}" tidak dapat dihapus karena masih terhubung dengan ${existing._count.products} produk, ${existing._count.purchases} pembelian, dan ${existing._count.stockMovements} mutasi stok. Nonaktifkan supplier ini sebagai gantinya.`,
    );
  }

  const deleted = await db.$transaction(async (tx) => {
    const supplier = await tx.supplier.delete({
      where: { id },
      include: {
        _count: {
          select: { products: true, stockMovements: true, purchases: true },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "DELETE_SUPPLIER",
        entity: "supplier",
        entityId: supplier.id,
        description: `Menghapus supplier "${supplier.name}"`,
      },
    });

    return supplier;
  });

  return mapSupplier(deleted);
}
