import type { Prisma as BakeryPrisma } from "../../generated/prisma-bakery/client.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
} from "../../lib/bakery-prisma.js";
import type { UserRole } from "../../types/auth.js";
import { generateCsv } from "../../utils/csv.js";
import {
  ASIA_JAKARTA_TIMEZONE,
  addDaysJakarta,
  enumerateJakartaDates,
  formatJakartaDate,
  formatJakartaDateTime,
  jakartaDateRangeToUtc,
  resolveJakartaReportRange,
} from "../../utils/jakarta-time.js";
import type {
  BakeryExportCsvQuery,
  BakerySalesReportQuery,
} from "./bakery-reports.schema.js";

type PaymentMethodValue = "CASH" | "TRANSFER" | "QRIS" | "DEBIT";

const ALL_PAYMENT_METHODS: PaymentMethodValue[] = [
  "CASH",
  "TRANSFER",
  "QRIS",
  "DEBIT",
];

const PAYMENT_METHOD_LABELS: Record<PaymentMethodValue, string> = {
  CASH: "Cash",
  TRANSFER: "Transfer Bank",
  QRIS: "QRIS",
  DEBIT: "Kartu Debit",
};

export type GrossProfitStatus = "ACCURATE" | "PARTIAL" | "UNAVAILABLE" | "EMPTY";

export interface GrossProfitSummaryDTO {
  status: GrossProfitStatus;
  netSales: number;
  coveredNetSales: number;
  totalCogs: number | null;
  grossProfit: number | null;
  grossMarginPercent: number | null;
  totalItemsCount: number;
  completeSnapshotItemsCount: number;
  missingSnapshotItemsCount: number;
  missingSnapshotSalesCount: number;
  methodology: string;
  warning: string | null;
}

interface AllocatedSaleItem {
  saleId: string;
  invoiceNumber: string;
  soldAt: Date;
  jakartaDate: string;
  cashierName: string;
  customerName: string | null;
  paymentMethod: PaymentMethodValue;
  productId: string;
  productSku: string;
  productName: string;
  categoryName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  grossLineSubtotal: number;
  itemDiscount: number;
  allocatedGlobalDiscount: number;
  allocatedDiscount: number;
  netLineSales: number;
  costPriceSnapshot: number | null;
  lineCogs: number | null;
  lineGrossProfit: number | null;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function toCents(value: number): number {
  return Math.round(value * 100);
}

function fromCents(cents: number): number {
  return cents / 100;
}

/**
 * Mengalokasikan diskon per item dan diskon global (`Sale.globalDiscountAmount`)
 * secara proporsional ke setiap item berdasarkan sisa nilai bersih item setelah
 * diskon item. Item terakhir menerima sisa pembulatan (residual allocation dalam
 * satuan sen) sehingga SUM(netLineSales) === Sale.subtotal - Sale.discount.
 */
function allocateSaleItems(sale: {
  id: string;
  invoiceNumber: string;
  soldAt: Date;
  subtotal: BakeryPrisma.Decimal;
  itemDiscountTotal: BakeryPrisma.Decimal;
  globalDiscountAmount: BakeryPrisma.Decimal;
  discount: BakeryPrisma.Decimal;
  paymentMethod: PaymentMethodValue;
  customerName: string | null;
  cashier: { name: string };
  items: Array<{
    productId: string;
    productSku: string;
    productName: string;
    unit: string;
    quantity: number;
    unitPrice: BakeryPrisma.Decimal;
    discount: BakeryPrisma.Decimal;
    subtotal: BakeryPrisma.Decimal;
    costPriceSnapshot: BakeryPrisma.Decimal | null;
    product: {
      category: { name: string };
    };
  }>;
}): AllocatedSaleItem[] {
  const itemNetCentsList = sale.items.map((item) => {
    const grossCents = toCents(Number(item.subtotal));
    const directDiscCents = Math.max(0, toCents(Number(item.discount)));
    return Math.max(0, grossCents - directDiscCents);
  });
  const afterItemTotalCents = itemNetCentsList.reduce((sum, c) => sum + c, 0);

  const hasExplicitBreakdown =
    Number(sale.itemDiscountTotal) > 0 || Number(sale.globalDiscountAmount) > 0;
  const rawGlobalDiscountCents = hasExplicitBreakdown
    ? toCents(Number(sale.globalDiscountAmount))
    : toCents(Number(sale.discount));
  const orderDiscountCents = Math.min(
    Math.max(0, rawGlobalDiscountCents),
    afterItemTotalCents,
  );
  const jakartaDate = formatJakartaDate(sale.soldAt);

  let remainingOrderDiscountCents = orderDiscountCents;

  return sale.items.map((item, idx) => {
    const grossLineCents = toCents(Number(item.subtotal));
    const itemDirectDiscountCents = Math.max(0, toCents(Number(item.discount)));
    const afterItemLineCents = itemNetCentsList[idx] ?? 0;

    let allocatedOrderDiscountCents = 0;
    if (orderDiscountCents > 0 && afterItemTotalCents > 0) {
      if (idx === sale.items.length - 1) {
        allocatedOrderDiscountCents = remainingOrderDiscountCents;
      } else {
        allocatedOrderDiscountCents = Math.round(
          (orderDiscountCents * afterItemLineCents) / afterItemTotalCents,
        );
        allocatedOrderDiscountCents = Math.min(
          allocatedOrderDiscountCents,
          remainingOrderDiscountCents,
        );
        remainingOrderDiscountCents -= allocatedOrderDiscountCents;
      }
    }

    const totalItemDiscountCents =
      itemDirectDiscountCents + allocatedOrderDiscountCents;
    const netLineCents = Math.max(0, grossLineCents - totalItemDiscountCents);

    const snapshot =
      item.costPriceSnapshot !== null ? Number(item.costPriceSnapshot) : null;
    const lineCogs =
      snapshot !== null ? roundMoney(snapshot * item.quantity) : null;
    const netLineSales = fromCents(netLineCents);
    const lineGrossProfit =
      lineCogs !== null ? roundMoney(netLineSales - lineCogs) : null;

    return {
      saleId: sale.id,
      invoiceNumber: sale.invoiceNumber,
      soldAt: sale.soldAt,
      jakartaDate,
      cashierName: sale.cashier.name,
      customerName: sale.customerName,
      paymentMethod: sale.paymentMethod,
      productId: item.productId,
      productSku: item.productSku,
      productName: item.productName,
      categoryName: item.product.category.name,
      unit: item.unit,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      grossLineSubtotal: fromCents(grossLineCents),
      itemDiscount: fromCents(itemDirectDiscountCents),
      allocatedGlobalDiscount: fromCents(allocatedOrderDiscountCents),
      allocatedDiscount: fromCents(totalItemDiscountCents),
      netLineSales,
      costPriceSnapshot: snapshot,
      lineCogs,
      lineGrossProfit,
    };
  });
}

export function computeGrossProfitFromAllocated(
  allocatedItems: AllocatedSaleItem[],
): GrossProfitSummaryDTO {
  const methodology =
    "Laba Kotor = Penjualan Bersih (setelah alokasi diskon proporsional dengan sisa pembulatan pada item terakhir agar bebas selisih) - Total HPP (snapshot harga modal saat transaksi × kuantitas).";

  if (allocatedItems.length === 0) {
    return {
      status: "EMPTY",
      netSales: 0,
      coveredNetSales: 0,
      totalCogs: 0,
      grossProfit: 0,
      grossMarginPercent: 0,
      totalItemsCount: 0,
      completeSnapshotItemsCount: 0,
      missingSnapshotItemsCount: 0,
      missingSnapshotSalesCount: 0,
      methodology,
      warning: null,
    };
  }

  let totalNetSalesCents = 0;
  let coveredNetSalesCents = 0;
  let totalCogsCents = 0;
  let completeItems = 0;
  let missingItems = 0;
  const missingSaleIds = new Set<string>();

  for (const item of allocatedItems) {
    const netCents = toCents(item.netLineSales);
    totalNetSalesCents += netCents;

    if (item.lineCogs !== null) {
      completeItems += 1;
      coveredNetSalesCents += netCents;
      totalCogsCents += toCents(item.lineCogs);
    } else {
      missingItems += 1;
      missingSaleIds.add(item.saleId);
    }
  }

  const netSales = fromCents(totalNetSalesCents);
  const coveredNetSales = fromCents(coveredNetSalesCents);

  if (completeItems === 0) {
    return {
      status: "UNAVAILABLE",
      netSales,
      coveredNetSales: 0,
      totalCogs: null,
      grossProfit: null,
      grossMarginPercent: null,
      totalItemsCount: allocatedItems.length,
      completeSnapshotItemsCount: 0,
      missingSnapshotItemsCount: missingItems,
      missingSnapshotSalesCount: missingSaleIds.size,
      methodology,
      warning: `Data historis (${missingSaleIds.size} transaksi / ${missingItems} item) belum memiliki snapshot harga modal saat transaksi, sehingga laba kotor historis belum dapat dihitung secara akurat.`,
    };
  }

  const totalCogs = fromCents(totalCogsCents);
  const grossProfit = fromCents(coveredNetSalesCents - totalCogsCents);
  const grossMarginPercent =
    coveredNetSales > 0
      ? roundMoney((grossProfit / coveredNetSales) * 100)
      : 0;

  if (missingItems > 0) {
    return {
      status: "PARTIAL",
      netSales,
      coveredNetSales,
      totalCogs,
      grossProfit,
      grossMarginPercent,
      totalItemsCount: allocatedItems.length,
      completeSnapshotItemsCount: completeItems,
      missingSnapshotItemsCount: missingItems,
      missingSnapshotSalesCount: missingSaleIds.size,
      methodology,
      warning: `Sebagian data historis (${missingSaleIds.size} transaksi / ${missingItems} item) belum memiliki snapshot harga modal, sehingga laba kotor historis hanya dihitung dari ${completeItems} item yang memiliki snapshot modal terverifikasi.`,
    };
  }

  return {
    status: "ACCURATE",
    netSales,
    coveredNetSales,
    totalCogs,
    grossProfit,
    grossMarginPercent,
    totalItemsCount: allocatedItems.length,
    completeSnapshotItemsCount: completeItems,
    missingSnapshotItemsCount: 0,
    missingSnapshotSalesCount: 0,
    methodology,
    warning: null,
  };
}

async function fetchCompletedSalesWithItems(
  where: BakeryPrisma.SaleWhereInput,
) {
  const db = getBakeryPrisma();
  return db.sale.findMany({
    where: {
      ...where,
      status: "COMPLETED",
    },
    include: {
      cashier: {
        select: { id: true, name: true, role: true },
      },
      items: {
        include: {
          product: {
            select: {
              category: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: [{ soldAt: "desc" }, { id: "desc" }],
  });
}

export async function getBakerySalesReport(
  query: BakerySalesReportQuery,
  actorId: string,
  actorRole: UserRole,
) {
  const isAdmin = actorRole === "ADMIN";
  const resolved = resolveJakartaReportRange(
    query.preset,
    query.startDate,
    query.endDate,
  );

  if (!isBakeryDatabaseConfigured()) {
    return {
      timezone: ASIA_JAKARTA_TIMEZONE,
      scope: isAdmin ? "STORE" : "CASHIER",
      period: {
        preset: resolved.preset,
        startDate: resolved.startDate,
        endDate: resolved.endDate,
      },
      quickPeriods: {
        today: { transactions: 0, netSales: 0, totalRevenue: 0 },
        weekly: { transactions: 0, netSales: 0, totalRevenue: 0 },
        monthly: { transactions: 0, netSales: 0, totalRevenue: 0 },
      },
      summary: {
        totalTransactions: 0,
        totalItemsSold: 0,
        grossSales: 0,
        totalItemDiscount: 0,
        totalGlobalDiscount: 0,
        totalDiscount: 0,
        netSales: 0,
        totalTax: 0,
        totalRevenue: 0,
        averageOrderValue: 0,
      },
      grossProfit: null,
      dailySeries: [],
      paymentMethods: ALL_PAYMENT_METHODS.map((method) => ({
        method,
        label: PAYMENT_METHOD_LABELS[method],
        count: 0,
        totalAmount: 0,
        sharePercent: 0,
      })),
      topProducts: [],
      transactions: [],
      bakeryDatabaseReady: false,
    };
  }

  const db = getBakeryPrisma();
  const roleScope: BakeryPrisma.SaleWhereInput = isAdmin
    ? {}
    : { cashierId: actorId };

  // Hitung rentang cepat Asia/Jakarta: Hari Ini, 7 Hari (Mingguan), & Bulan Ini (Bulanan).
  const todayStr = formatJakartaDate();
  const weekStartStr = addDaysJakarta(todayStr, -6);
  const monthStartStr = `${todayStr.slice(0, 7)}-01`;
  const earliestQuickStr =
    weekStartStr < monthStartStr ? weekStartStr : monthStartStr;
  const quickBounds = jakartaDateRangeToUtc(earliestQuickStr, todayStr);

  const [rangeSales, quickSales] = await Promise.all([
    fetchCompletedSalesWithItems({
      ...roleScope,
      ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
      soldAt: {
        gte: resolved.gte,
        lte: resolved.lte,
      },
    }),
    db.sale.findMany({
      where: {
        ...roleScope,
        status: "COMPLETED",
        soldAt: {
          gte: quickBounds.gte,
          lte: quickBounds.lte,
        },
      },
      select: {
        soldAt: true,
        subtotal: true,
        discount: true,
        totalAmount: true,
      },
    }),
  ]);

  // 1. Ringkasan cepat: Hari Ini / Mingguan (7 hari) / Bulanan (Bulan Ini)
  const quickPeriods = {
    today: { transactions: 0, netSales: 0, totalRevenue: 0 },
    weekly: { transactions: 0, netSales: 0, totalRevenue: 0 },
    monthly: { transactions: 0, netSales: 0, totalRevenue: 0 },
  };

  for (const s of quickSales) {
    const jDate = formatJakartaDate(s.soldAt);
    const net = roundMoney(Number(s.subtotal) - Number(s.discount));
    const rev = Number(s.totalAmount);

    if (jDate === todayStr) {
      quickPeriods.today.transactions += 1;
      quickPeriods.today.netSales = roundMoney(
        quickPeriods.today.netSales + net,
      );
      quickPeriods.today.totalRevenue = roundMoney(
        quickPeriods.today.totalRevenue + rev,
      );
    }
    if (jDate >= weekStartStr && jDate <= todayStr) {
      quickPeriods.weekly.transactions += 1;
      quickPeriods.weekly.netSales = roundMoney(
        quickPeriods.weekly.netSales + net,
      );
      quickPeriods.weekly.totalRevenue = roundMoney(
        quickPeriods.weekly.totalRevenue + rev,
      );
    }
    if (jDate >= monthStartStr && jDate <= todayStr) {
      quickPeriods.monthly.transactions += 1;
      quickPeriods.monthly.netSales = roundMoney(
        quickPeriods.monthly.netSales + net,
      );
      quickPeriods.monthly.totalRevenue = roundMoney(
        quickPeriods.monthly.totalRevenue + rev,
      );
    }
  }

  // 2. Agregasi periode terpilih (single pass — tanpa N+1)
  let grossSales = 0;
  let totalItemDiscount = 0;
  let totalGlobalDiscount = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let totalRevenue = 0;
  let totalItemsSold = 0;

  const allAllocatedItems: AllocatedSaleItem[] = [];

  const dailyMap = new Map<
    string,
    {
      date: string;
      transactions: number;
      itemsSold: number;
      grossSales: number;
      itemDiscount: number;
      globalDiscount: number;
      discount: number;
      netSales: number;
      totalTax: number;
      totalRevenue: number;
      cogsAccumulator: number;
      coveredNetAccumulator: number;
      hasAnySnapshot: boolean;
      hasMissingSnapshot: boolean;
    }
  >();

  for (const dateStr of enumerateJakartaDates(
    resolved.startDate,
    resolved.endDate,
  )) {
    dailyMap.set(dateStr, {
      date: dateStr,
      transactions: 0,
      itemsSold: 0,
      grossSales: 0,
      itemDiscount: 0,
      globalDiscount: 0,
      discount: 0,
      netSales: 0,
      totalTax: 0,
      totalRevenue: 0,
      cogsAccumulator: 0,
      coveredNetAccumulator: 0,
      hasAnySnapshot: false,
      hasMissingSnapshot: false,
    });
  }

  const paymentMap = new Map<
    PaymentMethodValue,
    { count: number; totalAmount: number }
  >(ALL_PAYMENT_METHODS.map((m) => [m, { count: 0, totalAmount: 0 }]));

  const productMap = new Map<
    string,
    {
      productId: string;
      productSku: string;
      productName: string;
      categoryName: string;
      unit: string;
      quantitySold: number;
      grossSales: number;
      itemDiscount: number;
      allocatedGlobalDiscount: number;
      allocatedDiscount: number;
      netSales: number;
      cogsAccumulator: number;
      coveredNetAccumulator: number;
      hasAnySnapshot: boolean;
      hasMissingSnapshot: boolean;
    }
  >();

  const transactionsSummary: Array<{
    id: string;
    invoiceNumber: string;
    soldAt: Date;
    jakartaDate: string;
    cashierName: string;
    customerName: string | null;
    paymentMethod: PaymentMethodValue;
    itemCount: number;
    totalQuantity: number;
    subtotal: number;
    itemDiscountTotal: number;
    subtotalAfterItemDiscount: number;
    globalDiscountType: "NONE" | "PERCENTAGE" | "FIXED";
    globalDiscountValue: number;
    globalDiscountAmount: number;
    discount: number;
    netSales: number;
    taxEnabled: boolean;
    taxRate: number;
    tax: number;
    totalAmount: number;
    totalCogs: number | null;
    grossProfit: number | null;
    hasCompleteCostSnapshot: boolean;
  }> = [];

  for (const sale of rangeSales) {
    const sSub = Number(sale.subtotal);
    const sItemDisc = Number(sale.itemDiscountTotal);
    const hasExplicitDisc =
      sItemDisc > 0 || Number(sale.globalDiscountAmount) > 0;
    const sGlobalDisc = hasExplicitDisc
      ? Number(sale.globalDiscountAmount)
      : Number(sale.discount);
    const sDisc = Number(sale.discount);
    const sAfterItem = hasExplicitDisc
      ? Number(sale.subtotalAfterItemDiscount)
      : roundMoney(sSub - sItemDisc);
    const sTaxEnabled = sale.taxEnabled;
    const sTaxRate = Number(sale.taxRate);
    const sTax = Number(sale.tax);
    const sTotal = Number(sale.totalAmount);
    const sNet = roundMoney(sSub - sDisc);
    const jDate = formatJakartaDate(sale.soldAt);

    grossSales = roundMoney(grossSales + sSub);
    totalItemDiscount = roundMoney(totalItemDiscount + sItemDisc);
    totalGlobalDiscount = roundMoney(totalGlobalDiscount + sGlobalDisc);
    totalDiscount = roundMoney(totalDiscount + sDisc);
    totalTax = roundMoney(totalTax + sTax);
    totalRevenue = roundMoney(totalRevenue + sTotal);

    const allocated = allocateSaleItems(sale);
    allAllocatedItems.push(...allocated);

    let saleQty = 0;
    let saleCogs = 0;
    let saleCompleteSnapshot = allocated.length > 0;

    for (const item of allocated) {
      saleQty += item.quantity;
      if (item.lineCogs !== null) {
        saleCogs = roundMoney(saleCogs + item.lineCogs);
      } else {
        saleCompleteSnapshot = false;
      }

      const prodEntry = productMap.get(item.productId) ?? {
        productId: item.productId,
        productSku: item.productSku,
        productName: item.productName,
        categoryName: item.categoryName,
        unit: item.unit,
        quantitySold: 0,
        grossSales: 0,
        itemDiscount: 0,
        allocatedGlobalDiscount: 0,
        allocatedDiscount: 0,
        netSales: 0,
        cogsAccumulator: 0,
        coveredNetAccumulator: 0,
        hasAnySnapshot: false,
        hasMissingSnapshot: false,
      };
      prodEntry.quantitySold += item.quantity;
      prodEntry.grossSales = roundMoney(
        prodEntry.grossSales + item.grossLineSubtotal,
      );
      prodEntry.itemDiscount = roundMoney(
        prodEntry.itemDiscount + item.itemDiscount,
      );
      prodEntry.allocatedGlobalDiscount = roundMoney(
        prodEntry.allocatedGlobalDiscount + item.allocatedGlobalDiscount,
      );
      prodEntry.allocatedDiscount = roundMoney(
        prodEntry.allocatedDiscount + item.allocatedDiscount,
      );
      prodEntry.netSales = roundMoney(prodEntry.netSales + item.netLineSales);

      if (item.lineCogs !== null) {
        prodEntry.hasAnySnapshot = true;
        prodEntry.cogsAccumulator = roundMoney(
          prodEntry.cogsAccumulator + item.lineCogs,
        );
        prodEntry.coveredNetAccumulator = roundMoney(
          prodEntry.coveredNetAccumulator + item.netLineSales,
        );
      } else {
        prodEntry.hasMissingSnapshot = true;
      }
      productMap.set(item.productId, prodEntry);
    }

    totalItemsSold += saleQty;

    const dayEntry = dailyMap.get(jDate);
    if (dayEntry) {
      dayEntry.transactions += 1;
      dayEntry.itemsSold += saleQty;
      dayEntry.grossSales = roundMoney(dayEntry.grossSales + sSub);
      dayEntry.itemDiscount = roundMoney(dayEntry.itemDiscount + sItemDisc);
      dayEntry.globalDiscount = roundMoney(
        dayEntry.globalDiscount + sGlobalDisc,
      );
      dayEntry.discount = roundMoney(dayEntry.discount + sDisc);
      dayEntry.netSales = roundMoney(dayEntry.netSales + sNet);
      dayEntry.totalTax = roundMoney(dayEntry.totalTax + sTax);
      dayEntry.totalRevenue = roundMoney(dayEntry.totalRevenue + sTotal);

      for (const item of allocated) {
        if (item.lineCogs !== null) {
          dayEntry.hasAnySnapshot = true;
          dayEntry.cogsAccumulator = roundMoney(
            dayEntry.cogsAccumulator + item.lineCogs,
          );
          dayEntry.coveredNetAccumulator = roundMoney(
            dayEntry.coveredNetAccumulator + item.netLineSales,
          );
        } else {
          dayEntry.hasMissingSnapshot = true;
        }
      }
    }

    const payEntry = paymentMap.get(sale.paymentMethod);
    if (payEntry) {
      payEntry.count += 1;
      payEntry.totalAmount = roundMoney(payEntry.totalAmount + sTotal);
    }

    transactionsSummary.push({
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      soldAt: sale.soldAt,
      jakartaDate: jDate,
      cashierName: sale.cashier.name,
      customerName: sale.customerName,
      paymentMethod: sale.paymentMethod,
      itemCount: allocated.length,
      totalQuantity: saleQty,
      subtotal: sSub,
      itemDiscountTotal: sItemDisc,
      subtotalAfterItemDiscount: sAfterItem,
      globalDiscountType: hasExplicitDisc
        ? sale.globalDiscountType
        : sGlobalDisc > 0
          ? "FIXED"
          : "NONE",
      globalDiscountValue: hasExplicitDisc
        ? Number(sale.globalDiscountValue)
        : sGlobalDisc,
      globalDiscountAmount: sGlobalDisc,
      discount: sDisc,
      netSales: sNet,
      taxEnabled: sTaxEnabled,
      taxRate: sTaxRate,
      tax: sTax,
      totalAmount: sTotal,
      // HPP & laba kotor hanya untuk ADMIN dan hanya bila seluruh item memiliki snapshot.
      totalCogs: isAdmin && saleCompleteSnapshot ? saleCogs : null,
      grossProfit:
        isAdmin && saleCompleteSnapshot
          ? roundMoney(sNet - saleCogs)
          : null,
      hasCompleteCostSnapshot: saleCompleteSnapshot,
    });
  }

  const netSales = roundMoney(grossSales - totalDiscount);
  const totalTransactions = rangeSales.length;
  const averageOrderValue =
    totalTransactions > 0 ? roundMoney(totalRevenue / totalTransactions) : 0;

  const grossProfit = isAdmin
    ? computeGrossProfitFromAllocated(allAllocatedItems)
    : null;

  const dailySeries = Array.from(dailyMap.values()).map((day) => ({
    date: day.date,
    transactions: day.transactions,
    itemsSold: day.itemsSold,
    grossSales: day.grossSales,
    itemDiscount: day.itemDiscount,
    globalDiscount: day.globalDiscount,
    discount: day.discount,
    netSales: day.netSales,
    totalTax: day.totalTax,
    totalRevenue: day.totalRevenue,
    totalCogs:
      isAdmin && day.hasAnySnapshot ? day.cogsAccumulator : null,
    grossProfit:
      isAdmin && day.hasAnySnapshot
        ? roundMoney(day.coveredNetAccumulator - day.cogsAccumulator)
        : null,
    hasMissingSnapshot: isAdmin ? day.hasMissingSnapshot : false,
  }));

  const paymentMethods = ALL_PAYMENT_METHODS.map((method) => {
    const entry = paymentMap.get(method) ?? { count: 0, totalAmount: 0 };
    return {
      method,
      label: PAYMENT_METHOD_LABELS[method],
      count: entry.count,
      totalAmount: entry.totalAmount,
      sharePercent:
        totalRevenue > 0
          ? roundMoney((entry.totalAmount / totalRevenue) * 100)
          : 0,
    };
  });

  const topProducts = Array.from(productMap.values())
    .sort((a, b) =>
      b.quantitySold !== a.quantitySold
        ? b.quantitySold - a.quantitySold
        : b.netSales - a.netSales,
    )
    .map((p) => {
      const gp =
        isAdmin && p.hasAnySnapshot
          ? roundMoney(p.coveredNetAccumulator - p.cogsAccumulator)
          : null;
      const margin =
        gp !== null && p.coveredNetAccumulator > 0
          ? roundMoney((gp / p.coveredNetAccumulator) * 100)
          : null;

      return {
        productId: p.productId,
        productSku: p.productSku,
        productName: p.productName,
        categoryName: p.categoryName,
        unit: p.unit,
        quantitySold: p.quantitySold,
        grossSales: p.grossSales,
        itemDiscount: p.itemDiscount,
        allocatedGlobalDiscount: p.allocatedGlobalDiscount,
        allocatedDiscount: p.allocatedDiscount,
        netSales: p.netSales,
        totalCogs: isAdmin && p.hasAnySnapshot ? p.cogsAccumulator : null,
        grossProfit: gp,
        marginPercent: margin,
        hasMissingSnapshot: isAdmin ? p.hasMissingSnapshot : false,
      };
    });

  return {
    timezone: ASIA_JAKARTA_TIMEZONE,
    scope: isAdmin ? "STORE" : "CASHIER",
    period: {
      preset: resolved.preset,
      startDate: resolved.startDate,
      endDate: resolved.endDate,
    },
    quickPeriods,
    summary: {
      totalTransactions,
      totalItemsSold,
      grossSales,
      totalItemDiscount,
      totalGlobalDiscount,
      totalDiscount,
      netSales,
      totalTax,
      totalRevenue,
      averageOrderValue,
    },
    grossProfit,
    dailySeries,
    paymentMethods,
    topProducts,
    // Batasi pratinjau transaksi JSON (UI hanya menampilkan 25 terbaru; seluruh agregat dihitung penuh)
    // agar payload response tetap aman di bawah batas 4,5 MB Vercel Functions.
    transactions: transactionsSummary.slice(0, 200),
    bakeryDatabaseReady: true,
  };
}

export async function buildBakeryReportCsv(
  query: BakeryExportCsvQuery,
  actorId: string,
  actorRole: UserRole,
): Promise<{ fileName: string; csv: string }> {
  const isAdmin = actorRole === "ADMIN";
  const resolved = resolveJakartaReportRange(
    query.preset,
    query.startDate,
    query.endDate,
  );

  const fileSuffix = `${resolved.startDate}_sd_${resolved.endDate}`;

  if (query.type === "summary") {
    const report = await getBakerySalesReport(query, actorId, actorRole);
    const headers = isAdmin
      ? [
          "Tanggal (WIB)",
          "Jumlah Transaksi",
          "Item Terjual",
          "Penjualan Kotor (Rp)",
          "Diskon Item (Rp)",
          "Diskon Global (Rp)",
          "Total Diskon (Rp)",
          "Penjualan Bersih (Rp)",
          "Total PPN (Rp)",
          "Total Penerimaan (Rp)",
          "Total HPP (Rp)",
          "Laba Kotor (Rp)",
          "Catatan Snapshot Modal",
        ]
      : [
          "Tanggal (WIB)",
          "Jumlah Transaksi",
          "Item Terjual",
          "Penjualan Kotor (Rp)",
          "Diskon Item (Rp)",
          "Diskon Global (Rp)",
          "Total Diskon (Rp)",
          "Penjualan Bersih (Rp)",
          "Total PPN (Rp)",
          "Total Penerimaan (Rp)",
        ];

    const rows = report.dailySeries.map((day) =>
      isAdmin
        ? [
            day.date,
            day.transactions,
            day.itemsSold,
            day.grossSales,
            day.itemDiscount,
            day.globalDiscount,
            day.discount,
            day.netSales,
            day.totalTax,
            day.totalRevenue,
            day.totalCogs ?? "",
            day.grossProfit ?? "",
            day.hasMissingSnapshot
              ? "Sebagian data historis tanpa snapshot modal"
              : day.transactions > 0
                ? "Lengkap"
                : "-",
          ]
        : [
            day.date,
            day.transactions,
            day.itemsSold,
            day.grossSales,
            day.itemDiscount,
            day.globalDiscount,
            day.discount,
            day.netSales,
            day.totalTax,
            day.totalRevenue,
          ],
    );

    return {
      fileName: `ganzu-bakery-ringkasan-penjualan-${fileSuffix}.csv`,
      csv: generateCsv(headers, rows),
    };
  }

  // Ambil transaksi selesai dengan detail item & alokasi diskon
  const roleScope: BakeryPrisma.SaleWhereInput = isAdmin
    ? {}
    : { cashierId: actorId };

  const sales = isBakeryDatabaseConfigured()
    ? await fetchCompletedSalesWithItems({
        ...roleScope,
        ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
        soldAt: {
          gte: resolved.gte,
          lte: resolved.lte,
        },
      })
    : [];

  if (query.type === "transactions") {
    const headers = isAdmin
      ? [
          "Tanggal (WIB)",
          "Nomor Transaksi",
          "Kasir",
          "Pelanggan",
          "Daftar Produk",
          "Total Kuantitas",
          "Subtotal (Rp)",
          "Diskon Item (Rp)",
          "Diskon Global (Rp)",
          "Total Diskon (Rp)",
          "Status PPN",
          "Tarif PPN (%)",
          "Nominal PPN (Rp)",
          "Total (Rp)",
          "Metode Pembayaran",
          "HPP (Rp)",
          "Laba Kotor (Rp)",
        ]
      : [
          "Tanggal (WIB)",
          "Nomor Transaksi",
          "Kasir",
          "Pelanggan",
          "Daftar Produk",
          "Total Kuantitas",
          "Subtotal (Rp)",
          "Diskon Item (Rp)",
          "Diskon Global (Rp)",
          "Total Diskon (Rp)",
          "Status PPN",
          "Tarif PPN (%)",
          "Nominal PPN (Rp)",
          "Total (Rp)",
          "Metode Pembayaran",
        ];

    const rows = sales.map((sale) => {
      const allocated = allocateSaleItems(sale);
      const totalQty = allocated.reduce((sum, i) => sum + i.quantity, 0);
      const productListText = allocated
        .map((i) => `${i.productName} (${i.quantity} ${i.unit})`)
        .join("; ");
      const net = roundMoney(Number(sale.subtotal) - Number(sale.discount));
      const itemDiscVal = Number(sale.itemDiscountTotal);
      const hasExplicitDisc =
        itemDiscVal > 0 || Number(sale.globalDiscountAmount) > 0;
      const globalDiscVal = hasExplicitDisc
        ? Number(sale.globalDiscountAmount)
        : Number(sale.discount);
      const totalDiscVal = Number(sale.discount);
      const taxStatus =
        sale.taxEnabled || Number(sale.tax) > 0 ? "Aktif" : "Nonaktif";
      const taxRateVal = Number(sale.taxRate);
      const taxVal = Number(sale.tax);
      const allHaveSnapshot =
        allocated.length > 0 && allocated.every((i) => i.lineCogs !== null);
      const totalCogs = allHaveSnapshot
        ? roundMoney(
            allocated.reduce((sum, i) => sum + (i.lineCogs ?? 0), 0),
          )
        : null;
      const grossProfit =
        totalCogs !== null ? roundMoney(net - totalCogs) : null;

      return isAdmin
        ? [
            formatJakartaDateTime(sale.soldAt),
            sale.invoiceNumber,
            sale.cashier.name,
            sale.customerName ?? "Umum",
            productListText,
            totalQty,
            Number(sale.subtotal),
            itemDiscVal,
            globalDiscVal,
            totalDiscVal,
            taxStatus,
            taxRateVal,
            taxVal,
            Number(sale.totalAmount),
            PAYMENT_METHOD_LABELS[sale.paymentMethod],
            totalCogs ?? "",
            grossProfit ?? "",
          ]
        : [
            formatJakartaDateTime(sale.soldAt),
            sale.invoiceNumber,
            sale.cashier.name,
            sale.customerName ?? "Umum",
            productListText,
            totalQty,
            Number(sale.subtotal),
            itemDiscVal,
            globalDiscVal,
            totalDiscVal,
            taxStatus,
            taxRateVal,
            taxVal,
            Number(sale.totalAmount),
            PAYMENT_METHOD_LABELS[sale.paymentMethod],
          ];
    });

    return {
      fileName: `ganzu-bakery-detail-transaksi-${fileSuffix}.csv`,
      csv: generateCsv(headers, rows),
    };
  }

  // type === "products": Rincian setiap item produk terjual per transaksi
  const headers = isAdmin
    ? [
        "Tanggal (WIB)",
        "Nomor Transaksi",
        "Kasir",
        "SKU",
        "Produk",
        "Kategori",
        "Kuantitas",
        "Harga Jual (Rp)",
        "Diskon Item (Rp)",
        "Alokasi Diskon Global (Rp)",
        "Total Diskon (Rp)",
        "Total Bersih (Rp)",
        "Tarif PPN Transaksi (%)",
        "PPN Transaksi (Rp)",
        "Metode Pembayaran",
        "Harga Modal Snapshot (Rp)",
        "HPP (Rp)",
        "Laba Kotor (Rp)",
      ]
    : [
        "Tanggal (WIB)",
        "Nomor Transaksi",
        "Kasir",
        "SKU",
        "Produk",
        "Kategori",
        "Kuantitas",
        "Harga Jual (Rp)",
        "Diskon Item (Rp)",
        "Alokasi Diskon Global (Rp)",
        "Total Diskon (Rp)",
        "Total Bersih (Rp)",
        "Tarif PPN Transaksi (%)",
        "PPN Transaksi (Rp)",
        "Metode Pembayaran",
      ];

  const rows: (string | number | null)[][] = [];
  for (const sale of sales) {
    const allocated = allocateSaleItems(sale);
    const saleTaxRate = Number(sale.taxRate);
    const saleTaxAmount = Number(sale.tax);
    for (const item of allocated) {
      rows.push(
        isAdmin
          ? [
              formatJakartaDateTime(item.soldAt),
              item.invoiceNumber,
              item.cashierName,
              item.productSku,
              item.productName,
              item.categoryName,
              item.quantity,
              item.unitPrice,
              item.itemDiscount,
              item.allocatedGlobalDiscount,
              item.allocatedDiscount,
              item.netLineSales,
              saleTaxRate,
              saleTaxAmount,
              PAYMENT_METHOD_LABELS[item.paymentMethod],
              item.costPriceSnapshot ?? "",
              item.lineCogs ?? "",
              item.lineGrossProfit ?? "",
            ]
          : [
              formatJakartaDateTime(item.soldAt),
              item.invoiceNumber,
              item.cashierName,
              item.productSku,
              item.productName,
              item.categoryName,
              item.quantity,
              item.unitPrice,
              item.itemDiscount,
              item.allocatedGlobalDiscount,
              item.allocatedDiscount,
              item.netLineSales,
              saleTaxRate,
              saleTaxAmount,
              PAYMENT_METHOD_LABELS[item.paymentMethod],
            ],
      );
    }
  }

  return {
    fileName: `ganzu-bakery-produk-terjual-${fileSuffix}.csv`,
    csv: generateCsv(headers, rows),
  };
}
