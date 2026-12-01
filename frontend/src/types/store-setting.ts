export interface StoreSettingItem {
  id: string;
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
  updatedAt: string | null;
}

export interface UpdateStoreSettingPayload {
  storeName?: string;
  tagline?: string | null;
  address?: string | null;
  phone?: string | null;
  receiptHeader?: string | null;
  receiptFooter?: string | null;
  taxEnabled?: boolean;
  taxRate?: number;
  cashierMaxDiscountPercent?: number;
  cashierMaxDiscountAmount?: number;
}
