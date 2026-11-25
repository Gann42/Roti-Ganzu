import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";
import type { UserRole } from "../../types/auth.js";
import { ApiError } from "../../utils/api-error.js";
import type {
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from "./category.schema.js";

export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  productCount: number;
  createdAt: Date;
  updatedAt: Date;
}

function slugifyCategory(name: string): string {
  const base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

  return base || "kategori";
}

function mapCategory(row: {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  _count: { products: number };
}): CategoryDTO {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    isActive: row.isActive,
    productCount: row._count.products,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function generateUniqueSlug(
  name: string,
  excludeId?: string,
): Promise<string> {
  const db = getBakeryPrisma();
  const baseSlug = slugifyCategory(name);
  let candidate = baseSlug;
  let suffix = 2;

  while (true) {
    const existing = await db.category.findFirst({
      where: {
        slug: candidate,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });

    if (!existing) {
      return candidate;
    }

    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
}

export async function listCategories(
  query: ListCategoriesQuery,
  viewerRole: UserRole,
) {
  const { q, page, pageSize } = query;
  const skip = (page - 1) * pageSize;

  // Kasir hanya melihat kategori aktif yang dibutuhkan untuk transaksi/katalog.
  const effectiveIsActive =
    viewerRole === "CASHIER" ? true : query.isActive;

  if (!isBakeryDatabaseConfigured()) {
    return {
      categories: [] as CategoryDTO[],
      meta: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        summary: {
          totalCategories: 0,
          activeCategories: 0,
          inactiveCategories: 0,
          totalLinkedProducts: 0,
        },
        bakeryDatabaseReady: false,
      },
    };
  }

  const db = getBakeryPrisma();
  const where: BakeryPrisma.CategoryWhereInput = {
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
            { slug: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(effectiveIsActive !== undefined ? { isActive: effectiveIsActive } : {}),
  };

  const [rows, total, totalCategories, activeCategories, inactiveCategories, totalLinkedProducts] =
    await Promise.all([
      db.category.findMany({
        where,
        include: {
          _count: {
            select: { products: true },
          },
        },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        skip,
        take: pageSize,
      }),
      db.category.count({ where }),
      viewerRole === "CASHIER"
        ? db.category.count({ where: { isActive: true } })
        : db.category.count(),
      db.category.count({ where: { isActive: true } }),
      viewerRole === "CASHIER"
        ? Promise.resolve(0)
        : db.category.count({ where: { isActive: false } }),
      db.product.count(
        viewerRole === "CASHIER" ? { where: { isActive: true } } : undefined,
      ),
    ]);

  return {
    categories: rows.map(mapCategory),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      summary: {
        totalCategories,
        activeCategories,
        inactiveCategories,
        totalLinkedProducts,
      },
      bakeryDatabaseReady: true,
    },
  };
}

export async function getCategoryById(
  id: string,
  viewerRole: UserRole,
): Promise<CategoryDTO> {
  const db = requireBakeryPrisma("detail kategori");

  const category = await db.category.findUnique({
    where: { id },
    include: {
      _count: {
        select: { products: true },
      },
    },
  });

  if (!category || (viewerRole === "CASHIER" && !category.isActive)) {
    throw ApiError.notFound("Kategori produk tidak ditemukan.");
  }

  return mapCategory(category);
}

export async function createCategory(
  input: CreateCategoryInput,
  actorId: string,
): Promise<CategoryDTO> {
  const db = requireBakeryPrisma("penambahan kategori");

  const duplicate = await db.category.findFirst({
    where: {
      name: { equals: input.name, mode: "insensitive" },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw ApiError.conflict(`Kategori "${input.name}" sudah terdaftar.`);
  }

  const slug = await generateUniqueSlug(input.name);

  const created = await db.$transaction(async (tx) => {
    const category = await tx.category.create({
      data: {
        name: input.name,
        slug,
        description: input.description,
        isActive: input.isActive,
      },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "CREATE_CATEGORY",
        entity: "category",
        entityId: category.id,
        description: `Menambahkan kategori produk "${category.name}"`,
      },
    });

    return category;
  });

  return mapCategory(created);
}

export async function updateCategory(
  id: string,
  input: UpdateCategoryInput,
  actorId: string,
): Promise<CategoryDTO> {
  const db = requireBakeryPrisma("pembaruan kategori");

  const existing = await db.category.findUnique({
    where: { id },
    select: { id: true, name: true },
  });

  if (!existing) {
    throw ApiError.notFound("Kategori produk tidak ditemukan.");
  }

  const duplicate = await db.category.findFirst({
    where: {
      name: { equals: input.name, mode: "insensitive" },
      id: { not: id },
    },
    select: { id: true },
  });

  if (duplicate) {
    throw ApiError.conflict(`Kategori "${input.name}" sudah digunakan.`);
  }

  const nextSlug = await generateUniqueSlug(input.name, id);

  const updated = await db.$transaction(async (tx) => {
    const category = await tx.category.update({
      where: { id },
      data: {
        name: input.name,
        slug: nextSlug,
        description: input.description,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "UPDATE_CATEGORY",
        entity: "category",
        entityId: category.id,
        description: `Memperbarui kategori produk "${category.name}"`,
      },
    });

    return category;
  });

  return mapCategory(updated);
}

export async function updateCategoryStatus(
  id: string,
  isActive: boolean,
  actorId: string,
): Promise<CategoryDTO> {
  const db = requireBakeryPrisma("pembaruan status kategori");

  const existing = await db.category.findUnique({
    where: { id },
    select: { id: true, name: true },
  });

  if (!existing) {
    throw ApiError.notFound("Kategori produk tidak ditemukan.");
  }

  const updated = await db.$transaction(async (tx) => {
    const category = await tx.category.update({
      where: { id },
      data: { isActive },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: isActive ? "ACTIVATE_CATEGORY" : "DEACTIVATE_CATEGORY",
        entity: "category",
        entityId: category.id,
        description: `${isActive ? "Mengaktifkan" : "Menonaktifkan"} kategori "${category.name}"`,
      },
    });

    return category;
  });

  return mapCategory(updated);
}

export async function deleteCategory(
  id: string,
  actorId: string,
): Promise<CategoryDTO> {
  const db = requireBakeryPrisma("penghapusan kategori");

  const existing = await db.category.findUnique({
    where: { id },
    include: {
      _count: {
        select: { products: true },
      },
    },
  });

  if (!existing) {
    throw ApiError.notFound("Kategori produk tidak ditemukan.");
  }

  if (existing._count.products > 0) {
    throw ApiError.conflict(
      `Kategori "${existing.name}" tidak dapat dihapus karena masih memiliki ${existing._count.products} produk. Pindahkan produk ke kategori lain atau nonaktifkan kategori ini.`,
    );
  }

  const deleted = await db.$transaction(async (tx) => {
    const category = await tx.category.delete({
      where: { id },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "DELETE_CATEGORY",
        entity: "category",
        entityId: category.id,
        description: `Menghapus kategori produk "${category.name}"`,
      },
    });

    return category;
  });

  return mapCategory(deleted);
}
