import { compare, hash } from "bcryptjs";

import {
  disconnectBakeryPrisma,
  getBakeryPrisma,
} from "../../src/lib/bakery-prisma.js";

/**
 * Seed data awal GANZU BAKERY POS (Satu Toko).
 * Jalankan dengan: npm run bakery:db:seed
 * Hanya menyentuh BAKERY_DATABASE_URL (database/branch Neon khusus Bakery POS).
 */

const adminPassword =
  process.env.BAKERY_SEED_ADMIN_PASSWORD ?? process.env.SEED_ADMIN_PASSWORD;
const cashierPassword =
  process.env.BAKERY_SEED_CASHIER_PASSWORD ??
  process.env.SEED_RECEPTIONIST_PASSWORD;

if (!adminPassword || !cashierPassword) {
  throw new Error(
    "BAKERY_SEED_ADMIN_PASSWORD dan BAKERY_SEED_CASHIER_PASSWORD (atau SEED_ADMIN_PASSWORD / SEED_RECEPTIONIST_PASSWORD) wajib diisi di backend/.env.",
  );
}

if (adminPassword.length < 8 || cashierPassword.length < 8) {
  throw new Error("Password seed minimal 8 karakter.");
}

const adminEmail = "admin@ganzubakery.local";
const cashierEmail = "kasir@ganzubakery.local";

const categorySeeds = [
  {
    name: "Bread",
    slug: "bread",
    description: "Roti manis, roti tawar susu, sourdough, dan roti panggang harian GANZU BAKERY.",
  },
  {
    name: "Cake",
    slug: "cake",
    description: "Slice cake, cheesecake, brownies, dan kue spesial GANZU BAKERY.",
  },
  {
    name: "Pastry",
    slug: "pastry",
    description: "Croissant mentega, danish, pain au chocolat, dan puff pastry renyah.",
  },
  {
    name: "Cookies",
    slug: "cookies",
    description: "Soft baked cookies, choco chip cookies, dan kue kering artisan.",
  },
  {
    name: "Donuts",
    slug: "donuts",
    description: "Donat kentang empuk dengan aneka glaze dan isian krim pilihan.",
  },
  {
    name: "Drinks",
    slug: "drinks",
    description: "Kopi susu, cokelat hangat, teh artisan, dan minuman pendamping bakery.",
  },
] as const;

const supplierSeeds = [
  {
    name: "PT Tepung Nusantara",
    contactPerson: "Hendra Wijaya",
    phone: "081210001001",
    email: "order@tepungnusantara.local",
    address: "Jl. Industri Pangan No. 12, Surabaya",
    notes: "Supplier utama tepung terigu protein tinggi & sedang.",
  },
  {
    name: "CV Mentega & Dairy Prima",
    contactPerson: "Siti Rahmawati",
    phone: "081210001002",
    email: "sales@dairyprima.local",
    address: "Jl. Raya Susu Segar No. 45, Malang",
    notes: "Supplier butter premium, krim, dan keju cheddar/mozzarella.",
  },
  {
    name: "UD Cokelat & Topping Sejahtera",
    contactPerson: "Andi Pratama",
    phone: "081210001003",
    email: "cs@cokelatsejahtera.local",
    address: "Jl. Raya Kokoa No. 8, Sidoarjo",
    notes: "Supplier cokelat couverture, selai buah, dan kemasan bakery.",
  },
] as const;

const productSeeds = [
  {
    sku: "GB-BR-001",
    barcode: "899001000001",
    name: "Roti Cokelat Lumer",
    categorySlug: "bread",
    supplierName: "UD Cokelat & Topping Sejahtera",
    unit: "pcs",
    costPrice: 7_500,
    sellingPrice: 14_000,
    stock: 30,
    minStock: 8,
    description: "Roti manis isi cokelat ganache lumer panggang segar.",
  },
  {
    sku: "GB-BR-002",
    barcode: "899001000002",
    name: "Shokupan Roti Tawar Susu",
    categorySlug: "bread",
    supplierName: "PT Tepung Nusantara",
    unit: "loaf",
    costPrice: 14_000,
    sellingPrice: 28_000,
    stock: 16,
    minStock: 5,
    description: "Roti tawar susu ala Jepang yang lembut dan wangi mentega.",
  },
  {
    sku: "GB-BR-003",
    barcode: "899001000003",
    name: "Country Sourdough Loaf",
    categorySlug: "bread",
    supplierName: "PT Tepung Nusantara",
    unit: "loaf",
    costPrice: 20_000,
    sellingPrice: 42_000,
    stock: 8,
    minStock: 3,
    description: "Roti artisan fermentasi alami 24 jam dengan kulit renyah.",
  },
  {
    sku: "GB-PS-001",
    barcode: "899001000004",
    name: "Classic Butter Croissant",
    categorySlug: "pastry",
    supplierName: "CV Mentega & Dairy Prima",
    unit: "pcs",
    costPrice: 11_000,
    sellingPrice: 22_000,
    stock: 20,
    minStock: 6,
    description: "Croissant klasik dengan butter pilihan, renyah di luar dan lembut di dalam.",
  },
  {
    sku: "GB-PS-002",
    barcode: "899001000005",
    name: "Pain au Chocolat",
    categorySlug: "pastry",
    supplierName: "UD Cokelat & Topping Sejahtera",
    unit: "pcs",
    costPrice: 12_500,
    sellingPrice: 25_000,
    stock: 18,
    minStock: 5,
    description: "Pastry berlapis dengan batang dark chocolate di bagian tengah.",
  },
  {
    sku: "GB-CK-001",
    barcode: "899001000006",
    name: "Fudgy Dark Choco Brownies",
    categorySlug: "cake",
    supplierName: "UD Cokelat & Topping Sejahtera",
    unit: "box",
    costPrice: 38_000,
    sellingPrice: 68_000,
    stock: 12,
    minStock: 4,
    description: "Brownies panggang dark chocolate tekstur fudgy isi 12 potong.",
  },
  {
    sku: "GB-CK-002",
    barcode: "899001000007",
    name: "Basque Burnt Cheesecake Slice",
    categorySlug: "cake",
    supplierName: "CV Mentega & Dairy Prima",
    unit: "slice",
    costPrice: 19_000,
    sellingPrice: 36_000,
    stock: 14,
    minStock: 4,
    description: "Cheesecake karamel lembut bergaya Basque.",
  },
  {
    sku: "GB-CO-001",
    barcode: "899001000008",
    name: "Belgian Choco Chip Soft Cookie",
    categorySlug: "cookies",
    supplierName: "UD Cokelat & Topping Sejahtera",
    unit: "pcs",
    costPrice: 8_500,
    sellingPrice: 18_000,
    stock: 26,
    minStock: 8,
    description: "Soft baked cookie dengan potongan dark chocolate dan sea salt.",
  },
  {
    sku: "GB-CO-002",
    barcode: "899001000009",
    name: "Matcha White Choco Cookie",
    categorySlug: "cookies",
    supplierName: "CV Mentega & Dairy Prima",
    unit: "pcs",
    costPrice: 9_500,
    sellingPrice: 20_000,
    stock: 20,
    minStock: 6,
    description: "Cookie lembut rasa matcha Uji dengan white chocolate chunk.",
  },
  {
    sku: "GB-DN-001",
    barcode: "899001000010",
    name: "Classic Glazed Potato Donut",
    categorySlug: "donuts",
    supplierName: "PT Tepung Nusantara",
    unit: "pcs",
    costPrice: 6_000,
    sellingPrice: 12_000,
    stock: 32,
    minStock: 10,
    description: "Donat kentang empuk dengan lapisan glaze vanila tipis.",
  },
  {
    sku: "GB-DN-002",
    barcode: "899001000011",
    name: "Choco Hazelnut Bomboloni",
    categorySlug: "donuts",
    supplierName: "UD Cokelat & Topping Sejahtera",
    unit: "pcs",
    costPrice: 8_500,
    sellingPrice: 16_000,
    stock: 22,
    minStock: 6,
    description: "Donat bomboloni isi krim cokelat hazelnut melimpah.",
  },
  {
    sku: "GB-DR-001",
    barcode: "899001000012",
    name: "Es Kopi Susu Ganzu",
    categorySlug: "drinks",
    supplierName: "CV Mentega & Dairy Prima",
    unit: "cup",
    costPrice: 9_500,
    sellingPrice: 22_000,
    stock: 40,
    minStock: 10,
    description: "Espresso house blend dengan susu segar dan gula aren.",
  },
  {
    sku: "GB-DR-002",
    barcode: "899001000013",
    name: "Signature Belgian Hot Chocolate",
    categorySlug: "drinks",
    supplierName: "UD Cokelat & Topping Sejahtera",
    unit: "cup",
    costPrice: 11_000,
    sellingPrice: 25_000,
    stock: 35,
    minStock: 10,
    description: "Minuman cokelat pekat khas GANZU BAKERY.",
  },
] as const;

async function main() {
  const prisma = getBakeryPrisma();

  // 1. Pengaturan toko tunggal GANZU BAKERY
  await prisma.storeSetting.upsert({
    where: { id: "ganzu-bakery-main" },
    update: {
      storeName: "GANZU BAKERY",
      tagline: "Freshly Baked Everyday",
    },
    create: {
      id: "ganzu-bakery-main",
      storeName: "GANZU BAKERY",
      tagline: "Freshly Baked Everyday",
      address: null,
      phone: null,
      receiptHeader: "GANZU BAKERY — Freshly Baked Everyday",
      receiptFooter: "Terima kasih telah berbelanja di GANZU BAKERY!",
      taxEnabled: false,
      taxRate: 11,
      cashierMaxDiscountPercent: 20,
      cashierMaxDiscountAmount: 50_000,
    },
  });

  // 2. Akun Admin & Kasir
  const [adminHash, cashierHash] = await Promise.all([
    hash(adminPassword, 12),
    hash(cashierPassword, 12),
  ]);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      name: "Admin GANZU BAKERY",
      password: adminHash,
      role: "ADMIN",
      isActive: true,
    },
    create: {
      name: "Admin GANZU BAKERY",
      email: adminEmail,
      password: adminHash,
      role: "ADMIN",
      isActive: true,
    },
    select: { id: true, password: true },
  });

  const cashierUser = await prisma.user.upsert({
    where: { email: cashierEmail },
    update: {
      name: "Kasir GANZU BAKERY",
      password: cashierHash,
      role: "CASHIER",
      isActive: true,
    },
    create: {
      name: "Kasir GANZU BAKERY",
      email: cashierEmail,
      password: cashierHash,
      role: "CASHIER",
      isActive: true,
    },
    select: { id: true, password: true },
  });

  const [adminMatches, cashierMatches] = await Promise.all([
    compare(adminPassword, adminUser.password),
    compare(cashierPassword, cashierUser.password),
  ]);

  if (!adminMatches || !cashierMatches) {
    throw new Error("Verifikasi hash password seed GANZU BAKERY gagal.");
  }

  // 3. Kategori Produk
  const categoryMap = new Map<string, string>();
  for (const cat of categorySeeds) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        isActive: true,
      },
      create: {
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        isActive: true,
      },
      select: { id: true, slug: true },
    });
    categoryMap.set(record.slug, record.id);
  }

  // 4. Supplier
  const supplierMap = new Map<string, string>();
  for (const sup of supplierSeeds) {
    const existing = await prisma.supplier.findFirst({
      where: { name: sup.name },
      select: { id: true },
    });

    if (existing) {
      await prisma.supplier.update({
        where: { id: existing.id },
        data: {
          contactPerson: sup.contactPerson,
          phone: sup.phone,
          email: sup.email,
          address: sup.address,
          notes: sup.notes,
          isActive: true,
        },
      });
      supplierMap.set(sup.name, existing.id);
    } else {
      const created = await prisma.supplier.create({
        data: {
          name: sup.name,
          contactPerson: sup.contactPerson,
          phone: sup.phone,
          email: sup.email,
          address: sup.address,
          notes: sup.notes,
          isActive: true,
        },
        select: { id: true },
      });
      supplierMap.set(sup.name, created.id);
    }
  }

  // 5. Produk & Mutasi Stok Awal (idempoten: hanya buat produk & stok awal jika belum ada)
  let createdProducts = 0;
  for (const item of productSeeds) {
    const categoryId = categoryMap.get(item.categorySlug);
    if (!categoryId) continue;

    const supplierId = supplierMap.get(item.supplierName) ?? null;

    const existing = await prisma.product.findUnique({
      where: { sku: item.sku },
      select: { id: true },
    });

    if (!existing) {
      await prisma.$transaction(async (tx) => {
        const product = await tx.product.create({
          data: {
            sku: item.sku,
            barcode: item.barcode,
            name: item.name,
            categoryId,
            supplierId,
            unit: item.unit,
            costPrice: item.costPrice,
            sellingPrice: item.sellingPrice,
            stock: item.stock,
            minStock: item.minStock,
            description: item.description,
            isActive: true,
          },
          select: { id: true },
        });

        await tx.stockMovement.create({
          data: {
            productId: product.id,
            supplierId,
            type: "IN",
            quantity: item.stock,
            stockBefore: 0,
            stockAfter: item.stock,
            unitCost: item.costPrice,
            referenceType: "INITIAL_SEED",
            referenceId: product.id,
            notes: "Stok awal seed GANZU BAKERY",
            createdBy: adminUser.id,
          },
        });
      });
      createdProducts += 1;
    }
  }

  console.log(
    `[bakery-seed] Selesai: 1 store_settings (GANZU BAKERY), 2 akun (ADMIN & CASHIER), ` +
      `${categorySeeds.length} kategori, ${supplierSeeds.length} supplier, ` +
      `${productSeeds.length} produk (${createdProducts} baru ditambahkan).`,
  );
}

main()
  .catch((error) => {
    console.error("[bakery-seed] Gagal:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectBakeryPrisma();
  });
