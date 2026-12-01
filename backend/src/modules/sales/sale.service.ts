import crypto from "node:crypto";

import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
  requireBakeryPrisma,
} from "../../lib/bakery-prisma.js";
import type { UserRole } from "../../types/auth.js";
import { ApiError } from "../../utils/api-error.js";
import {
  addDaysJakarta,
  enumerateJakartaDates,
  formatJakartaDate,
  jakartaDateBoundsToUtc,
} from "../../utils/jakarta-time.js";
import { roundMoney } from "../../utils/ppn.js";
import {
  calculateOrderPricing,
  calculateProductUnitDiscount,
  type DiscountTypeValue,
} from "../../utils/pricing.js";
import { getPurchaseDashboardSummary } from "../purchases/purchase.service.js";
import type {
  CreateSaleInput,
  DashboardSummaryQuery,
  ListSalesQuery,
  PaymentMethodValue,
} from "./sale.schema.js";

export interface StoreInfoDTO {
  storeName: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  receiptHeader: string | null;
  receiptFooter: string | null;
  taxEnabled: boolean;
  taxRate: number;
  cashierMaxDiscountPercent: number;
  cashierMaxDiscountAmount: number;
}

export interface SaleItemDTO {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  costPrice: number | null;
  discountType: DiscountTypeValue;
  discountValue: number;
  discount: number;
  subtotal: number;
  netSubtotal: number;
}

export interface SalePaymentDTO {
  id: string;
  paymentCode: string;
  method: PaymentMethodValue;
  amount: number;
  receivedAmount: number;
  changeAmount: number;
  status: string;
  referenceNumber: string | null;
  paidAt: Date;
}

export interface SaleDTO {
  id: string;
  invoiceNumber: string;
  idempotencyKey: string | null;
  cashier: {
    id: string;
    name: string;
    role: string;
  };
  customerName: string | null;
  subtotal: number;
  itemDiscountTotal: number;
  subtotalAfterItemDiscount: number;
  globalDiscountType: DiscountTypeValue;
  globalDiscountValue: number;
  globalDiscountAmount: number;
  discount: number;
  taxableAmount: number;
  taxEnabled: boolean;
  taxRate: number;
  tax: number;
  totalAmount: number;
  paidAmount: number;
  changeAmount: number;
  paymentMethod: PaymentMethodValue;
  status: string;
  notes: string | null;
  soldAt: Date;
  createdAt: Date;
  itemCount: number;
  totalQuantity: number;
  items: SaleItemDTO[];
  payments: SalePaymentDTO[];
  store?: StoreInfoDTO;
}

interface LockedSaleProduct {
  id: string;
  sku: string;
  name: string;
  product_type: "FINISHED_GOOD" | "RAW_MATERIAL";
  unit: string;
  selling_price: string;
  cost_price: string;
  discount_enabled: boolean;
  discount_type: DiscountTypeValue;
  discount_value: string;
  stock: number;
  is_active: boolean;
}

const saleInclude = {
  cashier: {
    select: {
      id: true,
      name: true,
      role: true,
    },
  },
  items: {
    orderBy: { createdAt: "asc" as const },
  },
  payments: {
    orderBy: { paidAt: "asc" as const },
  },
} as const;

type SaleWithRelations = BakeryPrisma.SaleGetPayload<{
  include: typeof saleInclude;
}>;

const ALL_PAYMENT_METHODS: PaymentMethodValue[] = [
  "CASH",
  "TRANSFER",
  "QRIS",
  "DEBIT",
];

function generateCode(prefix: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const h = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${y}${m}${d}-${h}${min}${rand}`;
}

async function getStoreInfo(
  client: Pick<BakeryPrisma.TransactionClient, "storeSetting"> = getBakeryPrisma(),
): Promise<StoreInfoDTO> {
  const setting = await client.storeSetting.findUnique({
    where: { id: "ganzu-bakery-main" },
  });

  if (!setting) {
    return {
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
    };
  }

  return {
    storeName: setting.storeName,
    tagline: setting.tagline,
    address: setting.address,
    phone: setting.phone,
    receiptHeader: setting.receiptHeader,
    receiptFooter: setting.receiptFooter,
    taxEnabled: setting.taxEnabled,
    taxRate: Number(setting.taxRate),
    cashierMaxDiscountPercent: Number(setting.cashierMaxDiscountPercent),
    cashierMaxDiscountAmount: Number(setting.cashierMaxDiscountAmount),
  };
}

function mapSale(
  row: SaleWithRelations,
  viewerRole: UserRole,
  store?: StoreInfoDTO,
): SaleDTO {
  const items: SaleItemDTO[] = row.items.map((item) => {
    const lineSub = Number(item.subtotal);
    const lineDisc = Number(item.discount);
    return {
      id: item.id,
      productId: item.productId,
      productSku: item.productSku,
      productName: item.productName,
      unit: item.unit,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      costPrice:
        viewerRole === "ADMIN" && item.costPriceSnapshot !== null
          ? Number(item.costPriceSnapshot)
          : null,
      discountType: item.discountType,
      discountValue: Number(item.discountValue),
      discount: lineDisc,
      subtotal: lineSub,
      netSubtotal:
        Number(item.netSubtotal) > 0 || lineSub === lineDisc
          ? Number(item.netSubtotal)
          : Math.max(0, roundMoney(lineSub - lineDisc)),
    };
  });

  const payments: SalePaymentDTO[] = row.payments.map((p) => ({
    id: p.id,
    paymentCode: p.paymentCode,
    method: p.method,
    amount: Number(p.amount),
    receivedAmount: Number(p.receivedAmount),
    changeAmount: Number(p.changeAmount),
    status: p.status,
    referenceNumber: p.referenceNumber,
    paidAt: p.paidAt,
  }));

  return {
    id: row.id,
    invoiceNumber: row.invoiceNumber,
    idempotencyKey: row.idempotencyKey,
    cashier: row.cashier,
    customerName: row.customerName,
    subtotal: Number(row.subtotal),
    itemDiscountTotal: Number(row.itemDiscountTotal),
    subtotalAfterItemDiscount: Number(row.subtotalAfterItemDiscount),
    globalDiscountType: row.globalDiscountType,
    globalDiscountValue: Number(row.globalDiscountValue),
    globalDiscountAmount: Number(row.globalDiscountAmount),
    discount: Number(row.discount),
    taxableAmount: Number(row.taxableAmount),
    taxEnabled: row.taxEnabled,
    taxRate: Number(row.taxRate),
    tax: Number(row.tax),
    totalAmount: Number(row.totalAmount),
    paidAmount: Number(row.paidAmount),
    changeAmount: Number(row.changeAmount),
    paymentMethod: row.paymentMethod,
    status: row.status,
    notes: row.notes,
    soldAt: row.soldAt,
    createdAt: row.createdAt,
    itemCount: items.length,
    totalQuantity: items.reduce((sum, i) => sum + i.quantity, 0),
    items,
    payments,
    ...(store ? { store } : {}),
  };
}

export async function createSale(
  input: CreateSaleInput,
  actorId: string,
  actorRole: UserRole,
): Promise<{ sale: SaleDTO; idempotentReplay: boolean }> {
  const db = requireBakeryPrisma("transaksi penjualan POS");

  // 1. Cek idempotencyKey terlebih dahulu untuk mencegah transaksi ganda (double-click / retry).
  if (input.idempotencyKey) {
    const existing = await db.sale.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: saleInclude,
    });

    if (existing) {
      if (actorRole !== "ADMIN" && existing.cashierId !== actorId) {
        throw ApiError.conflict(
          "Kunci transaksi (idempotency key) sudah digunakan oleh transaksi lain.",
        );
      }
      const store = await getStoreInfo();
      return {
        sale: mapSale(existing, actorRole, store),
        idempotentReplay: true,
      };
    }
  }

  // 2. Gabungkan item dengan productId sama dan urutkan secara deterministik agar bebas deadlock saat FOR UPDATE.
  const mergedQuantities = new Map<string, number>();
  for (const item of input.items) {
    mergedQuantities.set(
      item.productId,
      (mergedQuantities.get(item.productId) ?? 0) + item.quantity,
    );
  }
  const sortedProductIds = Array.from(mergedQuantities.keys()).sort();

  try {
    const txResult = await db.$transaction(async (tx) => {
      // 3. Kunci seluruh baris produk dengan SELECT ... FOR UPDATE.
      const lockedProducts = new Map<string, LockedSaleProduct>();

      for (const productId of sortedProductIds) {
        const rows = await tx.$queryRaw<LockedSaleProduct[]>`
          SELECT
            id,
            sku,
            name,
            product_type::text AS product_type,
            unit,
            selling_price::text AS selling_price,
            cost_price::text AS cost_price,
            discount_enabled,
            discount_type::text AS discount_type,
            discount_value::text AS discount_value,
            stock,
            is_active
          FROM products
          WHERE id = ${productId}
          FOR UPDATE
        `;

        const product = rows[0];
        if (!product) {
          throw ApiError.notFound(
            `Produk dengan ID "${productId}" tidak ditemukan.`,
          );
        }

        lockedProducts.set(productId, product);
      }

      // 3b. Cek ulang idempotencyKey SETELAH memperoleh row-level lock agar request
      // double-click bersamaan (termasuk saat membeli stok terakhir) tetap mengembalikan
      // transaksi yang sudah sukses secara idempoten, bukan error "stok habis".
      if (input.idempotencyKey) {
        const alreadyCommitted = await tx.sale.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          include: saleInclude,
        });
        if (alreadyCommitted) {
          if (actorRole !== "ADMIN" && alreadyCommitted.cashierId !== actorId) {
            throw ApiError.conflict(
              "Kunci transaksi (idempotency key) sudah digunakan oleh transaksi lain.",
            );
          }
          return {
            sale: alreadyCommitted,
            store: await getStoreInfo(tx),
            idempotentReplay: true,
          };
        }
      }

      for (const productId of sortedProductIds) {
        const product = lockedProducts.get(productId)!;

        if (product.product_type === "RAW_MATERIAL") {
          throw ApiError.badRequest(
            `Bahan baku "${product.name}" tidak dapat dijual melalui POS Kasir.`,
          );
        }

        if (!product.is_active) {
          throw ApiError.badRequest(
            `Produk "${product.name}" sedang tidak tersedia untuk dijual.`,
          );
        }

        const requestedQty = mergedQuantities.get(productId) ?? 0;
        if (product.stock < requestedQty) {
          throw ApiError.badRequest(
            `Stok "${product.name}" tidak mencukupi (tersedia ${product.stock} ${product.unit}, diminta ${requestedQty} ${product.unit}).`,
          );
        }
      }

      // 4. Hitung seluruh harga, subtotal, pajak, dan total 100% di backend.
      // Sumber HPP snapshot (Stage 8.5): prioritaskan HPP aktual batch produksi terbaru
      // (> 0), lalu fallback ke cost_price master produk (> 0). Bila keduanya belum tersedia,
      // simpan costPriceSnapshot = null (JANGAN pernah mengarang HPP dari sellingPrice dan
      // JANGAN mengubah Product.costPrice maupun transaksi historis).
      const latestProductionCosts = await tx.production.findMany({
        where: {
          productId: { in: sortedProductIds },
          unitProductionCost: { gt: 0 },
        },
        distinct: ["productId"],
        orderBy: [{ producedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        select: {
          productId: true,
          unitProductionCost: true,
        },
      });
      const latestProductionCostMap = new Map<string, number>();
      for (const row of latestProductionCosts) {
        const val = roundMoney(Number(row.unitProductionCost));
        if (Number.isFinite(val) && val > 0) {
          latestProductionCostMap.set(row.productId, val);
        }
      }

      const store = await getStoreInfo(tx);

      // Resolusi harga pokok (HPP snapshot) & siapkan baris item sesuai urutan input.
      const resolvedGlobalType: DiscountTypeValue =
        input.globalDiscountType ??
        ((input.discount ?? 0) > 0 ? "FIXED" : "NONE");
      const resolvedGlobalValue =
        input.globalDiscountType !== undefined
          ? (input.globalDiscountValue ?? 0)
          : (input.discount ?? 0);

      let pricing;
      try {
        pricing = calculateOrderPricing({
          items: input.items.map((entry) => {
            const product = lockedProducts.get(entry.productId)!;
            const dbUnitPrice = roundMoney(Number(product.selling_price));
            const dbProductDiscount = calculateProductUnitDiscount({
              sellingPrice: dbUnitPrice,
              discountEnabled: Boolean(product.discount_enabled),
              discountType: product.discount_type,
              discountValue: Number(product.discount_value),
              productType: product.product_type,
            });

            // Tolak manipulasi harga / diskon produk dari frontend:
            // sumber kebenaran selalu dari master produk di database.
            if (
              entry.unitPrice !== undefined &&
              roundMoney(entry.unitPrice) !== dbUnitPrice
            ) {
              throw ApiError.badRequest(
                `Harga normal produk "${product.name}" tidak cocok dengan database. Silakan segarkan katalog POS.`,
              );
            }

            if (
              entry.discountedPrice !== undefined &&
              roundMoney(entry.discountedPrice) !== dbProductDiscount.discountedPrice
            ) {
              throw ApiError.badRequest(
                `Harga diskon produk "${product.name}" tidak sesuai dengan konfigurasi produk di database.`,
              );
            }

            if (
              entry.discountType !== undefined ||
              entry.discountValue !== undefined
            ) {
              const sentType = entry.discountType ?? "NONE";
              const sentValue = roundMoney(entry.discountValue ?? 0);
              const dbValue = roundMoney(dbProductDiscount.discountValue);
              if (
                sentType !== dbProductDiscount.discountType ||
                sentValue !== dbValue
              ) {
                throw ApiError.badRequest(
                  `Pengaturan diskon produk "${product.name}" tidak sesuai dengan database (tidak dapat diubah manual di POS).`,
                );
              }
            }

            return {
              unitPrice: dbUnitPrice,
              quantity: entry.quantity,
              discountType: dbProductDiscount.discountType,
              discountValue: dbProductDiscount.discountValue,
            };
          }),
          globalDiscountType: resolvedGlobalType,
          globalDiscountValue: resolvedGlobalValue,
          taxEnabled: store.taxEnabled,
          taxRate: store.taxRate,
        });
      } catch (err) {
        if (err instanceof ApiError) throw err;
        throw ApiError.badRequest(
          err instanceof Error
            ? err.message
            : "Perhitungan diskon transaksi tidak valid.",
        );
      }

      if (
        input.expectedTotal !== undefined &&
        Math.round(input.expectedTotal) !== Math.round(pricing.totalAmount)
      ) {
        throw ApiError.badRequest(
          `Total transaksi tidak sesuai dengan perhitungan server (Rp ${pricing.totalAmount.toLocaleString("id-ID")}). Silakan segarkan katalog POS.`,
        );
      }

      // Validasi batas diskon manual (Diskon Transaksi / Global) untuk role CASHIER.
      // Diskon otomatis per produk dikelola oleh ADMIN melalui Edit Produk.
      if (actorRole === "CASHIER" && pricing.globalDiscountAmount > 0) {
        const maxPct = store.cashierMaxDiscountPercent;
        const maxAmt = store.cashierMaxDiscountAmount;

        if (
          pricing.globalDiscountType === "PERCENTAGE" &&
          pricing.globalDiscountValue > maxPct
        ) {
          throw ApiError.forbidden(
            `Diskon global (${pricing.globalDiscountValue}%) melebihi batas maksimal Kasir (${maxPct}%).`,
          );
        }

        const maxGlobalByPct = Math.round(
          (pricing.subtotalAfterItemDiscount * Math.round(maxPct * 100)) /
            10000,
        );
        if (
          pricing.globalDiscountAmount > maxAmt ||
          pricing.globalDiscountAmount > maxGlobalByPct
        ) {
          throw ApiError.forbidden(
            `Diskon global (Rp ${pricing.globalDiscountAmount.toLocaleString("id-ID")}) melebihi batas maksimal Kasir (${maxPct}% / maks Rp ${maxAmt.toLocaleString("id-ID")}).`,
          );
        }
      }

      const preparedItems = input.items.map((entry, index) => {
        const product = lockedProducts.get(entry.productId)!;
        const pricedLine = pricing.items[index]!;
        const productionHpp = latestProductionCostMap.get(entry.productId);
        const masterCostPrice = roundMoney(Number(product.cost_price));

        let resolvedCostPrice = 0;
        let resolvedCostSnapshot: number | null = null;
        if (productionHpp !== undefined && productionHpp > 0) {
          resolvedCostPrice = productionHpp;
          resolvedCostSnapshot = productionHpp;
        } else if (Number.isFinite(masterCostPrice) && masterCostPrice > 0) {
          resolvedCostPrice = masterCostPrice;
          resolvedCostSnapshot = masterCostPrice;
        }

        return {
          product,
          quantity: pricedLine.quantity,
          unitPrice: pricedLine.unitPrice,
          costPrice: resolvedCostPrice,
          costPriceSnapshot: resolvedCostSnapshot,
          discountType: pricedLine.discountType,
          discountValue: pricedLine.discountValue,
          discountAmount: pricedLine.discountAmount,
          lineSubtotal: pricedLine.grossSubtotal,
          netSubtotal: pricedLine.netSubtotal,
        };
      });

      const subtotal = pricing.subtotal;
      const discount = pricing.totalDiscount;
      const tax = pricing.taxAmount;
      const totalAmount = pricing.totalAmount;

      if (totalAmount <= 0) {
        throw ApiError.badRequest("Total transaksi harus lebih dari 0.");
      }

      // 5. Validasi pembayaran ketat sesuai metode.
      const paidAmount = roundMoney(input.paidAmount);
      let changeAmount: number;

      if (input.paymentMethod === "CASH") {
        if (paidAmount < totalAmount) {
          const shortfall = roundMoney(totalAmount - paidAmount);
          throw ApiError.badRequest(
            `Pembayaran tunai kurang Rp ${shortfall.toLocaleString("id-ID")} (Total Rp ${totalAmount.toLocaleString("id-ID")}, diterima Rp ${paidAmount.toLocaleString("id-ID")}).`,
          );
        }
        changeAmount = roundMoney(paidAmount - totalAmount);
      } else {
        if (!input.paymentConfirmed) {
          throw ApiError.badRequest(
            `Konfirmasi penerimaan pembayaran ${input.paymentMethod} wajib dicentang sebelum menyelesaikan transaksi.`,
          );
        }
        if (Math.abs(paidAmount - totalAmount) > 0.009) {
          throw ApiError.badRequest(
            `Nominal pembayaran ${input.paymentMethod} (Rp ${paidAmount.toLocaleString("id-ID")}) harus sama persis dengan total transaksi (Rp ${totalAmount.toLocaleString("id-ID")}).`,
          );
        }
        changeAmount = 0;
      }

      const invoiceNumber = generateCode("GB");
      const paymentCode = generateCode("PAY");
      const now = new Date();

      // 6. Simpan Sale + SaleItems + SalePayment dalam satu transaksi atomik.
      const sale = await tx.sale.create({
        data: {
          invoiceNumber,
          idempotencyKey: input.idempotencyKey ?? null,
          cashierId: actorId,
          customerName: input.customerName,
          subtotal,
          itemDiscountTotal: pricing.itemDiscountTotal,
          subtotalAfterItemDiscount: pricing.subtotalAfterItemDiscount,
          globalDiscountType: pricing.globalDiscountType,
          globalDiscountValue: pricing.globalDiscountValue,
          globalDiscountAmount: pricing.globalDiscountAmount,
          discount,
          taxableAmount: pricing.taxableAmount,
          taxEnabled: pricing.taxEnabled,
          taxRate: pricing.taxRate,
          tax,
          totalAmount,
          paidAmount,
          changeAmount,
          paymentMethod: input.paymentMethod,
          status: "COMPLETED",
          notes: input.notes,
          soldAt: now,
          items: {
            create: preparedItems.map((entry) => ({
              productId: entry.product.id,
              productSku: entry.product.sku,
              productName: entry.product.name,
              unit: entry.product.unit,
              quantity: entry.quantity,
              unitPrice: entry.unitPrice,
              costPrice: entry.costPrice,
              costPriceSnapshot: entry.costPriceSnapshot,
              discountType: entry.discountType,
              discountValue: entry.discountValue,
              discount: entry.discountAmount,
              subtotal: entry.lineSubtotal,
              netSubtotal: entry.netSubtotal,
            })),
          },
          payments: {
            create: {
              paymentCode,
              method: input.paymentMethod,
              amount: totalAmount,
              receivedAmount: paidAmount,
              changeAmount,
              status: "SUCCESS",
              referenceNumber: input.referenceNumber,
              paidAt: now,
              createdBy: actorId,
              notes: input.notes,
            },
          },
        },
        include: saleInclude,
      });

      // 7. Kurangi stok produk & catat mutasi stok penjualan secara konsisten.
      const runningStockMap = new Map<string, number>();
      for (const entry of preparedItems) {
        const stockBefore =
          runningStockMap.get(entry.product.id) ?? entry.product.stock;
        const stockAfter = stockBefore - entry.quantity;
        runningStockMap.set(entry.product.id, stockAfter);

        await tx.product.update({
          where: { id: entry.product.id },
          data: { stock: stockAfter },
        });

        await tx.stockMovement.create({
          data: {
            productId: entry.product.id,
            type: "OUT",
            quantity: entry.quantity,
            stockBefore,
            stockAfter,
            unitCost: entry.costPrice,
            referenceType: "SALE",
            referenceId: sale.id,
            notes: `Penjualan POS ${invoiceNumber}`,
            createdBy: actorId,
          },
        });
      }

      const discountNote =
        discount > 0
          ? ` · Diskon total Rp ${discount.toLocaleString("id-ID")} (item Rp ${pricing.itemDiscountTotal.toLocaleString("id-ID")}, global Rp ${pricing.globalDiscountAmount.toLocaleString("id-ID")})`
          : "";

      await tx.activityLog.create({
        data: {
          userId: actorId,
          action: "CREATE_SALE",
          entity: "sale",
          entityId: sale.id,
          description: `Transaksi POS ${invoiceNumber} (${input.paymentMethod}) total Rp ${totalAmount.toLocaleString("id-ID")}${discountNote}`,
        },
      });

      if (discount > 0) {
        const discountedItemsSummary = preparedItems
          .filter((entry) => entry.discountAmount > 0)
          .map(
            (entry) =>
              `${entry.product.name}: ${
                entry.discountType === "PERCENTAGE"
                  ? `${entry.discountValue}% (-Rp ${entry.discountAmount.toLocaleString("id-ID")})`
                  : `-Rp ${entry.discountAmount.toLocaleString("id-ID")}`
              }`,
          )
          .join("; ");

        const globalPart =
          pricing.globalDiscountAmount > 0
            ? `Diskon global ${
                pricing.globalDiscountType === "PERCENTAGE"
                  ? `${pricing.globalDiscountValue}%`
                  : "nominal"
              } (-Rp ${pricing.globalDiscountAmount.toLocaleString("id-ID")})`
            : "";

        const combinedParts = [
          discountedItemsSummary ? `Item [${discountedItemsSummary}]` : "",
          globalPart,
        ]
          .filter(Boolean)
          .join(", ");

        await tx.activityLog.create({
          data: {
            userId: actorId,
            action: "APPLY_SALE_DISCOUNT",
            entity: "sale",
            entityId: sale.id,
            description: `Pemberian diskon pada ${invoiceNumber}: ${combinedParts} (Total diskon Rp ${discount.toLocaleString("id-ID")})`,
          },
        });
      }

      return { sale, store, idempotentReplay: false };
    });

    return {
      sale: mapSale(txResult.sale, actorRole, txResult.store),
      idempotentReplay: txResult.idempotentReplay,
    };
  } catch (error) {
    // Jika terjadi race-condition double-click bersamaan pada idempotencyKey yang sama,
    // kembalikan transaksi yang sudah berhasil tersimpan secara idempoten.
    if (
      input.idempotencyKey &&
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: string }).code === "P2002"
    ) {
      const existing = await db.sale.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: saleInclude,
      });
      if (existing && (actorRole === "ADMIN" || existing.cashierId === actorId)) {
        const store = await getStoreInfo();
        return {
          sale: mapSale(existing, actorRole, store),
          idempotentReplay: true,
        };
      }
    }
    throw error;
  }
}

export async function listSales(
  query: ListSalesQuery,
  actorId: string,
  actorRole: UserRole,
) {
  const { q, paymentMethod, status, startDate, endDate, page, pageSize } =
    query;
  const skip = (page - 1) * pageSize;

  if (startDate && endDate && startDate > endDate) {
    throw ApiError.badRequest(
      "Tanggal mulai tidak boleh lebih besar dari tanggal akhir.",
    );
  }

  if (!isBakeryDatabaseConfigured()) {
    return {
      sales: [] as SaleDTO[],
      meta: {
        page,
        pageSize,
        total: 0,
        totalPages: 1,
        summary: {
          totalTransactions: 0,
          totalRevenue: 0,
          totalItemsSold: 0,
          paymentBreakdown: ALL_PAYMENT_METHODS.map((method) => ({
            method,
            count: 0,
            totalAmount: 0,
          })),
        },
        bakeryDatabaseReady: false,
      },
    };
  }

  const db = getBakeryPrisma();

  const soldAtFilter = jakartaDateBoundsToUtc(startDate, endDate);

  // ADMIN melihat seluruh transaksi; CASHIER hanya melihat transaksinya sendiri.
  const where: BakeryPrisma.SaleWhereInput = {
    ...(actorRole === "CASHIER" ? { cashierId: actorId } : {}),
    ...(paymentMethod ? { paymentMethod } : {}),
    ...(status ? { status } : {}),
    ...(soldAtFilter ? { soldAt: soldAtFilter } : {}),
    ...(q
      ? {
          OR: [
            { invoiceNumber: { contains: q, mode: "insensitive" } },
            { customerName: { contains: q, mode: "insensitive" } },
            { cashier: { name: { contains: q, mode: "insensitive" } } },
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

  const [rows, total, allFilteredForSummary] = await Promise.all([
    db.sale.findMany({
      where,
      include: saleInclude,
      orderBy: [{ soldAt: "desc" }, { id: "desc" }],
      skip,
      take: pageSize,
    }),
    db.sale.count({ where }),
    db.sale.findMany({
      where: {
        ...where,
        status: "COMPLETED",
      },
      select: {
        totalAmount: true,
        paymentMethod: true,
        items: {
          select: { quantity: true },
        },
      },
    }),
  ]);

  const breakdownMap = new Map<
    PaymentMethodValue,
    { count: number; totalAmount: number }
  >(ALL_PAYMENT_METHODS.map((m) => [m, { count: 0, totalAmount: 0 }]));

  let totalRevenue = 0;
  let totalItemsSold = 0;

  for (const s of allFilteredForSummary) {
    const amount = Number(s.totalAmount);
    totalRevenue = roundMoney(totalRevenue + amount);
    totalItemsSold += s.items.reduce((acc, i) => acc + i.quantity, 0);
    const bucket = breakdownMap.get(s.paymentMethod);
    if (bucket) {
      bucket.count += 1;
      bucket.totalAmount = roundMoney(bucket.totalAmount + amount);
    }
  }

  return {
    sales: rows.map((row) => mapSale(row, actorRole)),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      summary: {
        totalTransactions: allFilteredForSummary.length,
        totalRevenue,
        totalItemsSold,
        paymentBreakdown: ALL_PAYMENT_METHODS.map((method) => ({
          method,
          count: breakdownMap.get(method)?.count ?? 0,
          totalAmount: breakdownMap.get(method)?.totalAmount ?? 0,
        })),
      },
      bakeryDatabaseReady: true,
    },
  };
}

export async function getSaleById(
  id: string,
  actorId: string,
  actorRole: UserRole,
): Promise<SaleDTO> {
  const db = requireBakeryPrisma("detail transaksi penjualan");

  const [sale, store] = await Promise.all([
    db.sale.findUnique({
      where: { id },
      include: saleInclude,
    }),
    getStoreInfo(),
  ]);

  if (!sale) {
    throw ApiError.notFound("Transaksi penjualan tidak ditemukan.");
  }

  if (actorRole === "CASHIER" && sale.cashierId !== actorId) {
    throw ApiError.forbidden(
      "Anda tidak memiliki akses untuk melihat transaksi milik kasir lain.",
    );
  }

  return mapSale(sale, actorRole, store);
}

export async function getBakeryDashboardSummary(
  query: DashboardSummaryQuery,
  actorId: string,
  actorRole: UserRole,
) {
  if (!isBakeryDatabaseConfigured()) {
    return {
      scope: actorRole === "ADMIN" ? "STORE" : "CASHIER",
      today: {
        salesTotal: 0,
        transactionCount: 0,
        itemsSold: 0,
      },
      overall: {
        totalRevenue: 0,
        totalTransactions: 0,
        averageOrderValue: 0,
      },
      grossProfit: null,
      paymentMethods: ALL_PAYMENT_METHODS.map((method) => ({
        method,
        count: 0,
        totalAmount: 0,
      })),
      topProducts: [],
      recentSales: [],
      inventorySnapshot: {
        totalProducts: 0,
        lowStockCount: 0,
        outOfStockCount: 0,
      },
      lowStockAlerts: [],
      dailyTrend: [],
      purchaseSummary: null,
      bakeryDatabaseReady: false,
    };
  }

  const db = getBakeryPrisma();
  const isAdmin = actorRole === "ADMIN";
  const baseScope: BakeryPrisma.SaleWhereInput = {
    status: "COMPLETED",
    ...(isAdmin ? {} : { cashierId: actorId }),
  };

  const todayStr = formatJakartaDate();
  const trendStartStr = addDaysJakarta(todayStr, -(query.days - 1));

  const [allCompletedSales, recentSalesRows, activeProducts, purchaseSummary] =
    await Promise.all([
      db.sale.findMany({
        where: baseScope,
        select: {
          id: true,
          subtotal: true,
          itemDiscountTotal: true,
          subtotalAfterItemDiscount: true,
          globalDiscountAmount: true,
          discount: true,
          totalAmount: true,
          paymentMethod: true,
          soldAt: true,
          items: {
            select: {
              productId: true,
              productSku: true,
              productName: true,
              quantity: true,
              subtotal: true,
              discount: true,
              costPriceSnapshot: true,
            },
          },
        },
      }),
      db.sale.findMany({
        where: baseScope,
        include: saleInclude,
        orderBy: [{ soldAt: "desc" }, { id: "desc" }],
        take: 5,
      }),
      db.product.findMany({
        where: {
          isActive: true,
          ...(isAdmin ? {} : { productType: "FINISHED_GOOD" }),
        },
        select: {
          id: true,
          sku: true,
          name: true,
          unit: true,
          stock: true,
          minStock: true,
        },
      }),
      isAdmin ? getPurchaseDashboardSummary() : Promise.resolve(null),
    ]);

  let todaySalesTotal = 0;
  let todayTxCount = 0;
  let todayItemsSold = 0;
  let overallRevenue = 0;

  // Agregasi laba kotor (khusus ADMIN, hanya dari costPriceSnapshot terverifikasi)
  let totalNetSalesCents = 0;
  let coveredNetSalesCents = 0;
  let totalCogsCents = 0;
  let completeCostItems = 0;
  let missingCostItems = 0;
  const missingCostSaleIds = new Set<string>();

  const paymentMap = new Map<
    PaymentMethodValue,
    { count: number; totalAmount: number }
  >(ALL_PAYMENT_METHODS.map((m) => [m, { count: 0, totalAmount: 0 }]));

  const productStats = new Map<
    string,
    {
      productId: string;
      productSku: string;
      productName: string;
      totalQuantity: number;
      totalRevenue: number;
    }
  >();

  const dailyMap = new Map<
    string,
    { date: string; transactions: number; revenue: number }
  >();
  for (const dateKey of enumerateJakartaDates(trendStartStr, todayStr)) {
    dailyMap.set(dateKey, { date: dateKey, transactions: 0, revenue: 0 });
  }

  for (const sale of allCompletedSales) {
    const amount = Number(sale.totalAmount);
    overallRevenue = roundMoney(overallRevenue + amount);

    const bucket = paymentMap.get(sale.paymentMethod);
    if (bucket) {
      bucket.count += 1;
      bucket.totalAmount = roundMoney(bucket.totalAmount + amount);
    }

    const dayKey = formatJakartaDate(sale.soldAt);
    if (dayKey === todayStr) {
      todaySalesTotal = roundMoney(todaySalesTotal + amount);
      todayTxCount += 1;
      todayItemsSold += sale.items.reduce((acc, i) => acc + i.quantity, 0);
    }

    const dayBucket = dailyMap.get(dayKey);
    if (dayBucket) {
      dayBucket.transactions += 1;
      dayBucket.revenue = roundMoney(dayBucket.revenue + amount);
    }

    // Alokasi diskon global proporsional (dalam sen) setelah diskon langsung per item.
    const itemNetCentsList = sale.items.map((it) =>
      Math.max(
        0,
        Math.round(Number(it.subtotal) * 100) -
          Math.max(0, Math.round(Number(it.discount) * 100)),
      ),
    );
    const afterItemSubtotalCents = itemNetCentsList.reduce(
      (sum, c) => sum + c,
      0,
    );
    const rawGlobalDiscountCents =
      Number(sale.itemDiscountTotal) > 0 || Number(sale.globalDiscountAmount) > 0
        ? Math.round(Number(sale.globalDiscountAmount) * 100)
        : Math.round(Number(sale.discount) * 100);
    const orderDiscountCents = Math.min(
      Math.max(0, rawGlobalDiscountCents),
      afterItemSubtotalCents,
    );
    let remainingDiscCents = orderDiscountCents;

    sale.items.forEach((item, idx) => {
      const existing = productStats.get(item.productId) ?? {
        productId: item.productId,
        productSku: item.productSku,
        productName: item.productName,
        totalQuantity: 0,
        totalRevenue: 0,
      };
      existing.totalQuantity += item.quantity;
      existing.totalRevenue = roundMoney(
        existing.totalRevenue + Number(item.subtotal),
      );
      productStats.set(item.productId, existing);

      if (isAdmin) {
        const afterItemCents = itemNetCentsList[idx] ?? 0;
        let allocDiscCents = 0;
        if (orderDiscountCents > 0 && afterItemSubtotalCents > 0) {
          if (idx === sale.items.length - 1) {
            allocDiscCents = remainingDiscCents;
          } else {
            allocDiscCents = Math.min(
              Math.round(
                (orderDiscountCents * afterItemCents) / afterItemSubtotalCents,
              ),
              remainingDiscCents,
            );
            remainingDiscCents -= allocDiscCents;
          }
        }
        const netCents = Math.max(0, afterItemCents - allocDiscCents);
        totalNetSalesCents += netCents;

        if (item.costPriceSnapshot !== null) {
          completeCostItems += 1;
          coveredNetSalesCents += netCents;
          totalCogsCents += Math.round(
            Number(item.costPriceSnapshot) * item.quantity * 100,
          );
        } else {
          missingCostItems += 1;
          missingCostSaleIds.add(sale.id);
        }
      }
    });
  }

  const topProducts = Array.from(productStats.values())
    .sort((a, b) =>
      b.totalQuantity !== a.totalQuantity
        ? b.totalQuantity - a.totalQuantity
        : b.totalRevenue - a.totalRevenue,
    )
    .slice(0, 5);

  const totalTransactions = allCompletedSales.length;
  const averageOrderValue =
    totalTransactions > 0 ? roundMoney(overallRevenue / totalTransactions) : 0;

  let grossProfit: {
    status: "ACCURATE" | "PARTIAL" | "UNAVAILABLE" | "EMPTY";
    netSales: number;
    coveredNetSales: number;
    totalCogs: number | null;
    grossProfit: number | null;
    grossMarginPercent: number | null;
    missingSnapshotSalesCount: number;
    warning: string | null;
  } | null = null;

  if (isAdmin) {
    const netSales = totalNetSalesCents / 100;
    const coveredNet = coveredNetSalesCents / 100;
    if (completeCostItems + missingCostItems === 0) {
      grossProfit = {
        status: "EMPTY",
        netSales: 0,
        coveredNetSales: 0,
        totalCogs: 0,
        grossProfit: 0,
        grossMarginPercent: 0,
        missingSnapshotSalesCount: 0,
        warning: null,
      };
    } else if (completeCostItems === 0) {
      grossProfit = {
        status: "UNAVAILABLE",
        netSales,
        coveredNetSales: 0,
        totalCogs: null,
        grossProfit: null,
        grossMarginPercent: null,
        missingSnapshotSalesCount: missingCostSaleIds.size,
        warning:
          "Transaksi historis belum memiliki snapshot harga modal sehingga laba kotor belum dapat dihitung akurat.",
      };
    } else {
      const cogs = totalCogsCents / 100;
      const gp = (coveredNetSalesCents - totalCogsCents) / 100;
      const margin = coveredNet > 0 ? roundMoney((gp / coveredNet) * 100) : 0;
      grossProfit = {
        status: missingCostItems > 0 ? "PARTIAL" : "ACCURATE",
        netSales,
        coveredNetSales: coveredNet,
        totalCogs: cogs,
        grossProfit: gp,
        grossMarginPercent: margin,
        missingSnapshotSalesCount: missingCostSaleIds.size,
        warning:
          missingCostItems > 0
            ? `${missingCostSaleIds.size} transaksi historis belum memiliki snapshot harga modal; laba kotor dihitung dari transaksi yang lengkap.`
            : null,
      };
    }
  }

  const lowStockAlerts = activeProducts
    .filter((p) => p.stock <= p.minStock)
    .sort((a, b) => a.stock - b.stock || a.name.localeCompare(b.name))
    .slice(0, 6);

  return {
    scope: isAdmin ? "STORE" : "CASHIER",
    today: {
      salesTotal: todaySalesTotal,
      transactionCount: todayTxCount,
      itemsSold: todayItemsSold,
    },
    overall: {
      totalRevenue: overallRevenue,
      totalTransactions,
      averageOrderValue,
    },
    grossProfit,
    paymentMethods: ALL_PAYMENT_METHODS.map((method) => ({
      method,
      count: paymentMap.get(method)?.count ?? 0,
      totalAmount: paymentMap.get(method)?.totalAmount ?? 0,
    })),
    topProducts,
    recentSales: recentSalesRows.map((row) => mapSale(row, actorRole)),
    inventorySnapshot: {
      totalProducts: activeProducts.length,
      lowStockCount: activeProducts.filter(
        (p) => p.stock > 0 && p.stock <= p.minStock,
      ).length,
      outOfStockCount: activeProducts.filter((p) => p.stock === 0).length,
    },
    lowStockAlerts,
    dailyTrend: Array.from(dailyMap.values()),
    purchaseSummary,
    bakeryDatabaseReady: true,
  };
}
