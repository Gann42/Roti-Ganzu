import { calculateSalePpn, roundMoney } from "./ppn.js";

export type DiscountTypeValue = "NONE" | "PERCENTAGE" | "FIXED";

export interface DiscountCalculationResult {
  discountType: DiscountTypeValue;
  discountValue: number;
  discountAmount: number;
  netAmount: number;
}

export interface OrderPricingItemInput {
  unitPrice: number;
  quantity: number;
  discountType?: DiscountTypeValue;
  discountValue?: number;
}

export interface OrderPricingItemResult {
  unitPrice: number;
  quantity: number;
  grossSubtotal: number;
  discountType: DiscountTypeValue;
  discountValue: number;
  discountAmount: number;
  netSubtotal: number;
}

export interface OrderPricingInput {
  items: OrderPricingItemInput[];
  globalDiscountType?: DiscountTypeValue;
  globalDiscountValue?: number;
  taxEnabled: boolean;
  taxRate: number;
}

export interface OrderPricingResult {
  items: OrderPricingItemResult[];
  subtotal: number;
  itemDiscountTotal: number;
  subtotalAfterItemDiscount: number;
  globalDiscountType: DiscountTypeValue;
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
 * Menghitung nominal diskon (PERCENTAGE atau FIXED) terhadap basis nominal.
 * Mengembalikan error message string jika nilai diskon tidak valid / melebihi basis.
 */
export function calculateDiscountAmount(params: {
  baseAmount: number;
  discountType?: DiscountTypeValue;
  discountValue?: number;
  label?: string;
}): DiscountCalculationResult {
  const baseAmount = Math.max(0, roundMoney(params.baseAmount));
  const rawType: DiscountTypeValue = params.discountType ?? "NONE";
  const rawValue = Number(params.discountValue ?? 0);
  const label = params.label ?? "Diskon";

  if (!Number.isFinite(rawValue) || rawValue < 0) {
    throw new Error(`${label} tidak boleh negatif.`);
  }

  if (rawType === "NONE" || rawValue === 0) {
    return {
      discountType: "NONE",
      discountValue: 0,
      discountAmount: 0,
      netAmount: baseAmount,
    };
  }

  if (rawType === "PERCENTAGE") {
    const normalizedPct = roundMoney(rawValue);
    if (normalizedPct > 100) {
      throw new Error(`${label} persentase tidak boleh lebih dari 100%.`);
    }
    const rawDiscount = Math.round(
      (baseAmount * Math.round(normalizedPct * 100)) / 10000,
    );
    const discountAmount = Math.min(baseAmount, Math.max(0, rawDiscount));
    return {
      discountType: "PERCENTAGE",
      discountValue: normalizedPct,
      discountAmount,
      netAmount: Math.max(0, roundMoney(baseAmount - discountAmount)),
    };
  }

  // FIXED
  const fixedAmount = roundMoney(rawValue);
  if (fixedAmount > baseAmount) {
    throw new Error(
      `${label} (Rp ${fixedAmount.toLocaleString("id-ID")}) tidak boleh melebihi nilai dasar (Rp ${baseAmount.toLocaleString("id-ID")}).`,
    );
  }

  return {
    discountType: "FIXED",
    discountValue: fixedAmount,
    discountAmount: fixedAmount,
    netAmount: Math.max(0, roundMoney(baseAmount - fixedAmount)),
  };
}

export interface ProductUnitDiscountResult {
  discountEnabled: boolean;
  discountType: DiscountTypeValue;
  discountValue: number;
  unitDiscountAmount: number;
  discountedPrice: number;
}

/**
 * Menghitung diskon per 1 unit produk sesuai konfigurasi pada master produk.
 */
export function calculateProductUnitDiscount(params: {
  sellingPrice: number;
  discountEnabled: boolean;
  discountType?: DiscountTypeValue;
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
    label: "Diskon produk",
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
 * Menghitung seluruh urutan harga transaksi POS:
 * 1. Harga normal × kuantitas
 * 2. Diskon otomatis dari masing-masing produk (unitDiscountAmount × kuantitas)
 * 3. Jumlahkan subtotal setelah diskon produk
 * 4. Kurangi diskon global
 * 5. Hitung PPN berdasarkan dasar pengenaan pajak (subtotal setelah semua diskon)
 * 6. Tambahkan PPN jika aktif -> Total Pembayaran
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
      label: "Diskon produk",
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
    label: "Diskon global",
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
