import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";
import type { UserRole } from "../../types/auth.js";
import { ApiError } from "../../utils/api-error.js";
import {
  calculateProductUnitDiscount,
  type DiscountTypeValue,
} from "../../utils/pricing.js";
import type {
  CreateProductInput,
  ListProductsQuery,
  ProductTypeValue,
  UpdateProductInput,
} from "./product.schema.js";

export interface ProductDTO {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  productType: ProductTypeValue;
  categoryId: string;
  category: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
  };
  supplierId: string | null;
  supplier: {
    id: string;
    name: string;
    isActive: boolean;
  } | null;
  description: string | null;
  unit: string;
  costPrice: number | null;
  sellingPrice: number;
  discountEnabled: boolean;
  discountType: DiscountTypeValue;
  discountValue: number;
  discountAmount: number;
  discountedPrice: number;
  stock: number;
  minStock: number;
  isLowStock: boolean;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const productInclude = {
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
    },
  },
  supplier: {
    select: {
      id: true,
      name: true,
      isActive: true,
    },
  },
} as const;

type ProductWithRelations = BakeryPrisma.ProductGetPayload<{
  include: typeof productInclude;
}>;

function mapProduct(
  row: ProductWithRelations,
  viewerRole: UserRole,
): ProductDTO {
  const sellingPrice = Number(row.sellingPrice);
  const rawDiscountValue = Number(row.discountValue);
  const computedDiscount = calculateProductUnitDiscount({
    sellingPrice,
    discountEnabled: row.discountEnabled,
    discountType: row.discountType,
    discountValue: rawDiscountValue,
    productType: row.productType,
  });

  return {
    id: row.id,
    sku: row.sku,
    barcode: row.barcode,
    name: row.name,
    productType: row.productType,
    categoryId: row.categoryId,
    category: row.category,
    supplierId: row.supplierId,
    supplier: viewerRole === "ADMIN" ? row.supplier : null,
    description: row.description,
    unit: row.unit,
    // Harga pokok/modal hanya ditampilkan ke ADMIN untuk menjaga kerahasiaan margin.
    costPrice: viewerRole === "ADMIN" ? Number(row.costPrice) : null,
    sellingPrice,
    discountEnabled: row.productType === "RAW_MATERIAL" ? false : row.discountEnabled,
    discountType: row.productType === "RAW_MATERIAL" ? "NONE" : row.discountType,
    discountValue: row.productType === "RAW_MATERIAL" ? 0 : rawDiscountValue,
    discountAmount: computedDiscount.unitDiscountAmount,
    discountedPrice: computedDiscount.discountedPrice,
    stock: row.stock,
    minStock: row.minStock,
    isLowStock: row.stock > 0 && row.stock <= row.minStock,
    imageUrl: row.imageUrl,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listProducts(
  query: ListProductsQuery,
  viewerRole: UserRole,
) {
  const { q, categoryId, supplierId, stockStatus, page, pageSize } = query;
  const skip = (page - 1) * pageSize;

  // Kasir hanya melihat produk jadi (FINISHED_GOOD) yang tersedia/aktif untuk transaksi POS.
  const effectiveIsActive =
    viewerRole === "CASHIER" ? true : query.isActive;
  const effectiveProductType: ProductTypeValue | undefined =
    viewerRole === "CASHIER" ? "FINISHED_GOOD" : query.productType;

  if (!isBakeryDatabaseConfigured()) {
    return {
      products: [] as ProductDTO[],
      meta: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        summary: {
          totalProducts: 0,
          activeProducts: 0,
          unavailableProducts: 0,
          lowStockProducts: 0,
          outOfStockProducts: 0,
          finishedGoodProducts: 0,
          rawMaterialProducts: 0,
        },
        bakeryDatabaseReady: false,
      },
    };
  }

  const db = getBakeryPrisma();
  const baseWhere: BakeryPrisma.ProductWhereInput = {
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { sku: { contains: q, mode: "insensitive" } },
            { barcode: { contains: q, mode: "insensitive" } },
            { description: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(viewerRole === "ADMIN" && supplierId ? { supplierId } : {}),
    ...(effectiveProductType ? { productType: effectiveProductType } : {}),
    ...(effectiveIsActive !== undefined ? { isActive: effectiveIsActive } : {}),
  };

  // Karena low-stock membandingkan kolom stock <= minStock, filter low ditangani akurat.
  let rows: ProductWithRelations[];
  let total: number;

  if (stockStatus === "low") {
    const candidates = await db.product.findMany({
      where: {
        ...baseWhere,
        stock: { gt: 0 },
      },
      include: productInclude,
      orderBy: [{ stock: "asc" }, { name: "asc" }],
    });

    const lowOnly = candidates.filter((item) => item.stock <= item.minStock);
    total = lowOnly.length;
    rows = lowOnly.slice(skip, skip + pageSize);
  } else {
    const where: BakeryPrisma.ProductWhereInput = {
      ...baseWhere,
      ...(stockStatus === "out" ? { stock: 0 } : {}),
      ...(stockStatus === "available" ? { stock: { gt: 0 } } : {}),
    };

    [rows, total] = await Promise.all([
      db.product.findMany({
        where,
        include: productInclude,
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
        skip,
        take: pageSize,
      }),
      db.product.count({ where }),
    ]);
  }

  const summaryScope: BakeryPrisma.ProductWhereInput =
    viewerRole === "CASHIER"
      ? { isActive: true, productType: "FINISHED_GOOD" }
      : {};

  const stockSnapshot = await db.product.findMany({
    where: summaryScope,
    select: {
      isActive: true,
      productType: true,
      stock: true,
      minStock: true,
    },
  });

  const totalProducts = stockSnapshot.length;
  const activeProducts = stockSnapshot.filter((p) => p.isActive).length;
  const unavailableProducts =
    viewerRole === "CASHIER"
      ? 0
      : stockSnapshot.filter((p) => !p.isActive).length;
  const outOfStockProducts = stockSnapshot.filter((p) => p.stock === 0).length;
  const lowStockProducts = stockSnapshot.filter(
    (p) => p.stock > 0 && p.stock <= p.minStock,
  ).length;
  const finishedGoodProducts = stockSnapshot.filter(
    (p) => p.productType === "FINISHED_GOOD",
  ).length;
  const rawMaterialProducts =
    viewerRole === "CASHIER"
      ? 0
      : stockSnapshot.filter((p) => p.productType === "RAW_MATERIAL").length;

  return {
    products: rows.map((row) => mapProduct(row, viewerRole)),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      summary: {
        totalProducts,
        activeProducts,
        unavailableProducts,
        lowStockProducts,
        outOfStockProducts,
        finishedGoodProducts,
        rawMaterialProducts,
      },
      bakeryDatabaseReady: true,
    },
  };
}

export async function getProductById(
  id: string,
  viewerRole: UserRole,
): Promise<ProductDTO> {
  const db = requireBakeryPrisma("detail produk");

  const product = await db.product.findUnique({
    where: { id },
    include: productInclude,
  });

  if (
    !product ||
    (viewerRole === "CASHIER" &&
      (!product.isActive || product.productType !== "FINISHED_GOOD"))
  ) {
    throw ApiError.notFound("Produk tidak ditemukan.");
  }

  return mapProduct(product, viewerRole);
}

function normalizeProductDiscountFields(input: {
  productType: ProductTypeValue;
  sellingPrice: number;
  discountEnabled: boolean;
  discountType: DiscountTypeValue;
  discountValue: number;
}) {
  if (input.productType === "RAW_MATERIAL") {
    return {
      discountEnabled: false,
      discountType: "NONE" as const,
      discountValue: 0,
    };
  }

  return {
    discountEnabled: Boolean(input.discountEnabled),
    discountType: input.discountType,
    discountValue: input.discountType === "NONE" ? 0 : input.discountValue,
  };
}

function formatDiscountLogSummary(params: {
  discountEnabled: boolean;
  discountType: DiscountTypeValue;
  discountValue: number;
  sellingPrice: number;
}): string {
  const calc = calculateProductUnitDiscount({
    sellingPrice: params.sellingPrice,
    discountEnabled: params.discountEnabled,
    discountType: params.discountType,
    discountValue: params.discountValue,
  });
  if (!calc.discountEnabled || calc.unitDiscountAmount <= 0) {
    return `OFF (Harga jual Rp ${params.sellingPrice.toLocaleString("id-ID")})`;
  }
  const valueLabel =
    calc.discountType === "PERCENTAGE"
      ? `${calc.discountValue}%`
      : `Rp ${calc.discountValue.toLocaleString("id-ID")}`;
  return `ON (${calc.discountType} ${valueLabel}, Harga normal Rp ${params.sellingPrice.toLocaleString("id-ID")} -> Rp ${calc.discountedPrice.toLocaleString("id-ID")})`;
}

export async function createProduct(
  input: CreateProductInput,
  actorId: string,
): Promise<ProductDTO> {
  const db = requireBakeryPrisma("penambahan produk");

  const [skuConflict, barcodeConflict, category, supplier] = await Promise.all([
    db.product.findFirst({
      where: { sku: { equals: input.sku, mode: "insensitive" } },
      select: { id: true },
    }),
    input.barcode
      ? db.product.findFirst({
          where: { barcode: { equals: input.barcode, mode: "insensitive" } },
          select: { id: true },
        })
      : Promise.resolve(null),
    db.category.findUnique({
      where: { id: input.categoryId },
      select: { id: true, name: true },
    }),
    input.supplierId
      ? db.supplier.findUnique({
          where: { id: input.supplierId },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  if (skuConflict) {
    throw ApiError.conflict(`SKU "${input.sku}" sudah digunakan produk lain.`);
  }

  if (barcodeConflict) {
    throw ApiError.conflict(
      `Barcode "${input.barcode}" sudah terdaftar pada produk lain.`,
    );
  }

  if (!category) {
    throw ApiError.badRequest("Kategori produk tidak ditemukan.");
  }

  if (input.supplierId && !supplier) {
    throw ApiError.badRequest("Supplier yang dipilih tidak ditemukan.");
  }

  const normalizedDiscount = normalizeProductDiscountFields(input);

  const created = await db.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        sku: input.sku,
        barcode: input.barcode,
        name: input.name,
        productType: input.productType,
        categoryId: input.categoryId,
        supplierId: input.supplierId,
        description: input.description,
        unit: input.unit,
        costPrice: input.costPrice,
        sellingPrice: input.sellingPrice,
        discountEnabled: normalizedDiscount.discountEnabled,
        discountType: normalizedDiscount.discountType,
        discountValue: normalizedDiscount.discountValue,
        stock: input.stock,
        minStock: input.minStock,
        imageUrl: input.imageUrl,
        isActive: input.isActive,
      },
      include: productInclude,
    });

    if (input.stock > 0) {
      await tx.stockMovement.create({
        data: {
          productId: product.id,
          supplierId: input.supplierId,
          type: "IN",
          quantity: input.stock,
          stockBefore: 0,
          stockAfter: input.stock,
          unitCost: input.costPrice,
          referenceType: "INITIAL_STOCK",
          referenceId: product.id,
          notes: "Stok awal saat penambahan produk baru",
          createdBy: actorId,
        },
      });
    }

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "CREATE_PRODUCT",
        entity: "product",
        entityId: product.id,
        description: `Menambahkan produk "${product.name}" (SKU: ${product.sku})`,
      },
    });

    if (
      normalizedDiscount.discountEnabled &&
      normalizedDiscount.discountValue > 0
    ) {
      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: "UPDATE_PRODUCT_DISCOUNT",
          entity: "product",
          entityId: product.id,
          description: `Mengatur diskon produk "${product.name}": ${formatDiscountLogSummary({
            ...normalizedDiscount,
            sellingPrice: input.sellingPrice,
          })}`,
        },
      });
    }

    return product;
  });

  return mapProduct(created, "ADMIN");
}

export async function updateProduct(
  id: string,
  input: UpdateProductInput,
  actorId: string,
): Promise<ProductDTO> {
  const db = requireBakeryPrisma("pembaruan produk");

  const existing = await db.product.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      sku: true,
      productType: true,
      sellingPrice: true,
      discountEnabled: true,
      discountType: true,
      discountValue: true,
      stock: true,
      supplierId: true,
      recipe: { select: { id: true, code: true } },
      _count: {
        select: {
          usedInRecipes: true,
        },
      },
    },
  });

  if (!existing) {
    throw ApiError.notFound("Produk tidak ditemukan.");
  }

  if (existing.productType !== input.productType) {
    if (input.productType === "RAW_MATERIAL" && existing.recipe) {
      throw ApiError.conflict(
        `Produk "${existing.name}" sudah memiliki resep (${existing.recipe.code}) sehingga tidak dapat diubah menjadi Bahan Baku.`,
      );
    }
    if (
      input.productType === "FINISHED_GOOD" &&
      existing._count.usedInRecipes > 0
    ) {
      throw ApiError.conflict(
        `Bahan baku "${existing.name}" sedang digunakan pada ${existing._count.usedInRecipes} resep produk sehingga tidak dapat diubah menjadi Produk Jadi.`,
      );
    }
  }

  const [skuConflict, barcodeConflict, category, supplier] = await Promise.all([
    db.product.findFirst({
      where: {
        sku: { equals: input.sku, mode: "insensitive" },
        id: { not: id },
      },
      select: { id: true },
    }),
    input.barcode
      ? db.product.findFirst({
          where: {
            barcode: { equals: input.barcode, mode: "insensitive" },
            id: { not: id },
          },
          select: { id: true },
        })
      : Promise.resolve(null),
    db.category.findUnique({
      where: { id: input.categoryId },
      select: { id: true },
    }),
    input.supplierId
      ? db.supplier.findUnique({
          where: { id: input.supplierId },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  if (skuConflict) {
    throw ApiError.conflict(`SKU "${input.sku}" sudah digunakan produk lain.`);
  }

  if (barcodeConflict) {
    throw ApiError.conflict(
      `Barcode "${input.barcode}" sudah digunakan produk lain.`,
    );
  }

  if (!category) {
    throw ApiError.badRequest("Kategori produk tidak ditemukan.");
  }

  if (input.supplierId && !supplier) {
    throw ApiError.badRequest("Supplier yang dipilih tidak ditemukan.");
  }

  const normalizedDiscount = normalizeProductDiscountFields(input);
  const discountChanged =
    existing.discountEnabled !== normalizedDiscount.discountEnabled ||
    existing.discountType !== normalizedDiscount.discountType ||
    Number(existing.discountValue) !== normalizedDiscount.discountValue;

  const updated = await db.$transaction(async (tx) => {
    const product = await tx.product.update({
      where: { id },
      data: {
        sku: input.sku,
        barcode: input.barcode,
        name: input.name,
        productType: input.productType,
        categoryId: input.categoryId,
        supplierId: input.supplierId,
        description: input.description,
        unit: input.unit,
        costPrice: input.costPrice,
        sellingPrice: input.sellingPrice,
        discountEnabled: normalizedDiscount.discountEnabled,
        discountType: normalizedDiscount.discountType,
        discountValue: normalizedDiscount.discountValue,
        stock: input.stock,
        minStock: input.minStock,
        imageUrl: input.imageUrl,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: productInclude,
    });

    if (input.stock !== existing.stock) {
      await tx.stockMovement.create({
        data: {
          productId: product.id,
          supplierId: input.supplierId,
          type: "ADJUSTMENT",
          quantity: Math.abs(input.stock - existing.stock),
          stockBefore: existing.stock,
          stockAfter: input.stock,
          unitCost: input.costPrice,
          referenceType: "PRODUCT_UPDATE",
          referenceId: product.id,
          notes: `Penyesuaian stok melalui edit produk (${existing.stock} -> ${input.stock})`,
          createdBy: actorId,
        },
      });
    }

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "UPDATE_PRODUCT",
        entity: "product",
        entityId: product.id,
        description: `Memperbarui produk "${product.name}" (SKU: ${product.sku})`,
      },
    });

    if (discountChanged) {
      const beforeSummary = formatDiscountLogSummary({
        discountEnabled: existing.discountEnabled,
        discountType: existing.discountType,
        discountValue: Number(existing.discountValue),
        sellingPrice: Number(existing.sellingPrice),
      });
      const afterSummary = formatDiscountLogSummary({
        ...normalizedDiscount,
        sellingPrice: input.sellingPrice,
      });

      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: "UPDATE_PRODUCT_DISCOUNT",
          entity: "product",
          entityId: product.id,
          description: `Mengubah pengaturan diskon produk "${product.name}" (${product.sku}): ${beforeSummary} -> ${afterSummary}`,
        },
      });
    }

    return product;
  });

  return mapProduct(updated, "ADMIN");
}

export async function updateProductStatus(
  id: string,
  isActive: boolean,
  actorId: string,
): Promise<ProductDTO> {
  const db = requireBakeryPrisma("pembaruan status produk");

  const existing = await db.product.findUnique({
    where: { id },
    select: { id: true },
  });

  if (!existing) {
    throw ApiError.notFound("Produk tidak ditemukan.");
  }

  const updated = await db.$transaction(async (tx) => {
    const product = await tx.product.update({
      where: { id },
      data: { isActive },
      include: productInclude,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: isActive ? "ACTIVATE_PRODUCT" : "DEACTIVATE_PRODUCT",
        entity: "product",
        entityId: product.id,
        description: `${isActive ? "Menandai tersedia" : "Menandai tidak tersedia"} produk "${product.name}"`,
      },
    });

    return product;
  });

  return mapProduct(updated, "ADMIN");
}

export async function deleteProduct(
  id: string,
  actorId: string,
): Promise<ProductDTO> {
  const db = requireBakeryPrisma("penghapusan produk");

  const existing = await db.product.findUnique({
    where: { id },
    include: {
      ...productInclude,
      recipe: { select: { id: true, code: true } },
      _count: {
        select: {
          saleItems: true,
          usedInRecipes: true,
          productions: true,
          productionUsages: true,
        },
      },
    },
  });

  if (!existing) {
    throw ApiError.notFound("Produk tidak ditemukan.");
  }

  if (existing._count.saleItems > 0) {
    throw ApiError.conflict(
      `Produk "${existing.name}" tidak dapat dihapus karena sudah memiliki ${existing._count.saleItems} riwayat transaksi penjualan. Ubah status menjadi Tidak Tersedia sebagai gantinya.`,
    );
  }

  if (existing.recipe) {
    throw ApiError.conflict(
      `Produk "${existing.name}" tidak dapat dihapus karena masih memiliki resep (${existing.recipe.code}). Hapus atau nonaktifkan resep terlebih dahulu.`,
    );
  }

  if (existing._count.usedInRecipes > 0) {
    throw ApiError.conflict(
      `Bahan baku "${existing.name}" tidak dapat dihapus karena masih digunakan pada ${existing._count.usedInRecipes} resep produk. Ubah status menjadi Tidak Tersedia sebagai gantinya.`,
    );
  }

  if (
    existing._count.productions > 0 ||
    existing._count.productionUsages > 0
  ) {
    throw ApiError.conflict(
      `Produk "${existing.name}" tidak dapat dihapus karena sudah tercatat dalam riwayat produksi.`,
    );
  }

  const operationalMovements = await db.stockMovement.count({
    where: {
      productId: id,
      NOT: {
        referenceType: { in: ["INITIAL_STOCK", "INITIAL_SEED"] },
      },
    },
  });

  if (operationalMovements > 0) {
    throw ApiError.conflict(
      `Produk "${existing.name}" memiliki ${operationalMovements} riwayat mutasi stok operasional sehingga tidak dapat dihapus permanen. Ubah status menjadi Tidak Tersedia sebagai gantinya.`,
    );
  }

  const deleted = await db.$transaction(async (tx) => {
    await tx.stockMovement.deleteMany({
      where: { productId: id },
    });

    const product = await tx.product.delete({
      where: { id },
      include: productInclude,
    });

    await tx.activityLog.create({
      data: {
        userId: actorId,
        action: "DELETE_PRODUCT",
        entity: "product",
        entityId: product.id,
        description: `Menghapus produk "${product.name}" (SKU: ${product.sku})`,
      },
    });

    return product;
  });

  return mapProduct(deleted, "ADMIN");
}
