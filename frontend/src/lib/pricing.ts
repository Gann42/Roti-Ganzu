import { calculateSalePpn, formatTaxRate, roundMoney } from "./ppn";

export type DiscountType = "NONE" | "PERCENTAGE" | "FIXED";

export interface DiscountCalculationResult {
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  netAmount: number;
}

export interface OrderPricingItemInput {
  unitPrice: number;
  quantity: number;
  discountType?: DiscountType;
  discountValue?: number;
}

export interface OrderPricingItemResult {
  unitPrice: number;
  quantity: number;
  grossSubtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  netSubtotal: number;
}

export interface OrderPricingInput {
  items: OrderPricingItemInput[];
  globalDiscountType?: DiscountType;
  globalDiscountValue?: number;
  taxEnabled: boolean;
  taxRate: number;
}

export interface OrderPricingResult {
  items: OrderPricingItemResult[];
  subtotal: number;
  itemDiscountTotal: number;
  subtotalAfterItemDiscount: number;
  globalDiscountType: DiscountType;
  globalDiscountValue: number;
  globalDiscountAmount: number;
  totalDiscount: number;
  taxableAmount: number;
  taxEnabled: boolean;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
}

/**
 * Menghitung nominal diskon (PERCENTAGE atau FIXED) terhadap basis nominal secara
 * identik dengan `backend/src/utils/pricing.ts`.
 */
export function calculateDiscountAmount(params: {
  baseAmount: number;
  discountType?: DiscountType;
  discountValue?: number;
}): DiscountCalculationResult {
  const baseAmount = Math.max(0, roundMoney(params.baseAmount));
  const rawType: DiscountType = params.discountType ?? "NONE";
  const rawValue = Number(params.discountValue ?? 0);

  if (!Number.isFinite(rawValue) || rawValue <= 0 || rawType === "NONE") {
    return {
      discountType: "NONE",
      discountValue: 0,
      discountAmount: 0,
      netAmount: baseAmount,
    };
  }

  if (rawType === "PERCENTAGE") {
    const clampedPct = Math.min(100, Math.max(0, roundMoney(rawValue)));
    const rawDiscount = Math.round(
      (baseAmount * Math.round(clampedPct * 100)) / 10000,
    );
    const discountAmount = Math.min(baseAmount, Math.max(0, rawDiscount));
    return {
      discountType: "PERCENTAGE",
      discountValue: clampedPct,
      discountAmount,
      netAmount: Math.max(0, roundMoney(baseAmount - discountAmount)),
    };
  }

  const fixedAmount = Math.min(baseAmount, Math.max(0, roundMoney(rawValue)));
  return {
    discountType: "FIXED",
    discountValue: fixedAmount,
    discountAmount: fixedAmount,
    netAmount: Math.max(0, roundMoney(baseAmount - fixedAmount)),
  };
}

export interface ProductUnitDiscountResult {
  discountEnabled: boolean;
  discountType: DiscountType;
  discountValue: number;
  unitDiscountAmount: number;
  discountedPrice: number;
}

/**
 * Menghitung diskon per 1 unit produk sesuai konfigurasi master produk,
 * identik dengan `backend/src/utils/pricing.ts`.
 */
export function calculateProductUnitDiscount(params: {
  sellingPrice: number;
  discountEnabled: boolean;
  discountType?: DiscountType;
  discountValue?: number;
  productType?: "FINISHED_GOOD" | "RAW_MATERIAL";
}): ProductUnitDiscountResult {
  const sellingPrice = Math.max(0, roundMoney(params.sellingPrice));
  if (
    params.productType === "RAW_MATERIAL" ||
    !params.discountEnabled ||
    params.discountType === "NONE" ||
    !params.discountType ||
    (params.discountValue ?? 0) <= 0
  ) {
    return {
      discountEnabled: false,
      discountType: "NONE",
      discountValue: 0,
      unitDiscountAmount: 0,
      discountedPrice: sellingPrice,
    };
  }

  const res = calculateDiscountAmount({
    baseAmount: sellingPrice,
    discountType: params.discountType,
    discountValue: params.discountValue,
  });

  return {
    discountEnabled: res.discountType !== "NONE" && res.discountAmount > 0,
    discountType: res.discountType,
    discountValue: res.discountValue,
    unitDiscountAmount: res.discountAmount,
    discountedPrice: res.netAmount,
  };
}

/**
 * Menghitung total keranjang POS sesuai urutan:
 * 1. Harga normal × kuantitas
 * 2. Diskon otomatis per produk (unitDiscountAmount × kuantitas)
 * 3. Subtotal setelah diskon produk
 * 4. Diskon global
 * 5. Dasar pengenaan PPN = subtotal setelah semua diskon
 * 6. PPN (jika aktif) -> Total Pembayaran
 */
export function calculateOrderPricing(
  input: OrderPricingInput,
): OrderPricingResult {
  let subtotal = 0;
  let itemDiscountTotal = 0;

  const computedItems: OrderPricingItemResult[] = input.items.map((item) => {
    const unitPrice = Math.max(0, roundMoney(item.unitPrice));
    const quantity = Math.max(0, Math.round(item.quantity));
    const grossSubtotal = roundMoney(unitPrice * quantity);

    const unitDisc = calculateDiscountAmount({
      baseAmount: unitPrice,
      discountType: item.discountType,
      discountValue: item.discountValue,
    });

    const discountAmount = Math.min(
      grossSubtotal,
      roundMoney(unitDisc.discountAmount * quantity),
    );
    const netSubtotal = Math.max(0, roundMoney(grossSubtotal - discountAmount));

    subtotal = roundMoney(subtotal + grossSubtotal);
    itemDiscountTotal = roundMoney(itemDiscountTotal + discountAmount);

    return {
      unitPrice,
      quantity,
      grossSubtotal,
      discountType: unitDisc.discountType,
      discountValue: unitDisc.discountValue,
      discountAmount,
      netSubtotal,
    };
  });

  const subtotalAfterItemDiscount = Math.max(
    0,
    roundMoney(subtotal - itemDiscountTotal),
  );

  const globalDisc = calculateDiscountAmount({
    baseAmount: subtotalAfterItemDiscount,
    discountType: input.globalDiscountType,
    discountValue: input.globalDiscountValue,
  });

  const totalDiscount = roundMoney(
    itemDiscountTotal + globalDisc.discountAmount,
  );

  const ppn = calculateSalePpn({
    subtotal,
    discount: totalDiscount,
    taxEnabled: input.taxEnabled,
    taxRate: input.taxRate,
  });

  return {
    items: computedItems,
    subtotal,
    itemDiscountTotal,
    subtotalAfterItemDiscount,
    globalDiscountType: globalDisc.discountType,
    globalDiscountValue: globalDisc.discountValue,
    globalDiscountAmount: globalDisc.discountAmount,
    totalDiscount,
    taxableAmount: ppn.taxableAmount,
    taxEnabled: ppn.taxEnabled,
    taxRate: ppn.taxRate,
    taxAmount: ppn.taxAmount,
    totalAmount: ppn.totalAmount,
  };
}

export function formatDiscountBadge(
  discountType: DiscountType,
  discountValue: number,
): string {
  if (discountType === "PERCENTAGE" && discountValue > 0) {
    return `${formatTaxRate(discountValue)}%`;
  }
  return "Nominal";
}
