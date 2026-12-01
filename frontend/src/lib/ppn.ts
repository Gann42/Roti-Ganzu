export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface PpnCalculationInput {
  subtotal: number;
  discount: number;
  taxEnabled: boolean;
  taxRate: number;
}

export interface PpnCalculationResult {
  subtotal: number;
  discount: number;
  taxableAmount: number;
  taxEnabled: boolean;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
}

/**
 * Menghitung Dasar Pengenaan PPN, Nominal PPN, dan Total Pembayaran secara identik
 * dengan logika backend (`backend/src/utils/ppn.ts`).
 */
export function calculateSalePpn(
  input: PpnCalculationInput,
): PpnCalculationResult {
  const subtotal = Math.max(0, roundMoney(input.subtotal));
  const discount = Math.min(Math.max(0, roundMoney(input.discount)), subtotal);
  const taxableAmount = Math.max(0, roundMoney(subtotal - discount));
  const normalizedRate =
    input.taxEnabled && Number.isFinite(input.taxRate) && input.taxRate > 0
      ? roundMoney(input.taxRate)
      : 0;
  const taxAmount =
    input.taxEnabled && normalizedRate > 0
      ? Math.round((taxableAmount * Math.round(normalizedRate * 100)) / 10000)
      : 0;
  const totalAmount = roundMoney(taxableAmount + taxAmount);

  return {
    subtotal,
    discount,
    taxableAmount,
    taxEnabled: Boolean(input.taxEnabled),
    taxRate: input.taxEnabled ? roundMoney(Math.max(0, input.taxRate)) : 0,
    taxAmount,
    totalAmount,
  };
}

/**
 * Memformat persentase PPN agar angka bulat tampil ringkas (11 -> "11")
 * dan angka desimal tetap presisi (11.5 -> "11,5").
 */
export function formatTaxRate(rate: number): string {
  if (!Number.isFinite(rate)) return "0";
  const rounded = Math.round(rate * 100) / 100;
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(rounded);
}
