"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  Building2,
  CheckCircle2,
  Croissant,
  ExternalLink,
  LoaderCircle,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Store,
  Tag,
  Trash2,
  X,
} from "lucide-react";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ProductImage } from "@/components/shared/product-image";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth";
import { listCategories } from "@/features/categories";
import { listProducts } from "@/features/products";
import {
  getStoreSetting,
  StoreSettingsDialog,
} from "@/features/store-settings";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatNumber } from "@/lib/format";
import { formatTaxRate } from "@/lib/ppn";
import {
  calculateOrderPricing,
  formatDiscountBadge,
  type DiscountType,
} from "@/lib/pricing";
import type { CategoryItem } from "@/types/category";
import type { ProductItem } from "@/types/product";
import type { PaymentMethod, SaleRecord } from "@/types/sale";

import {
  checkMidtransStatus,
  createMidtransSnapToken,
  createSale,
  getMidtransConfig,
  type MidtransConfigData,
} from "../api/sales-api";
import { DiscountDialog } from "./discount-dialog";
import { ReceiptDialog } from "./receipt-dialog";

interface SnapResult {
  transaction_id?: string;
  order_id?: string;
  payment_type?: string;
  status_message?: string;
  va_numbers?: Array<{ bank?: string; va_number?: string }>;
  permata_va_number?: string;
  bill_key?: string;
  biller_code?: string;
  [key: string]: unknown;
}

interface PendingMidtransState {
  orderId: string;
  snapToken: string;
  redirectUrl?: string;
  expectedAmount: number;
  transactionId?: string;
  paymentType?: string;
  vaNumber?: string;
  bank?: string;
}

interface CheckoutSnapshot {
  items: Array<{
    productId: string;
    quantity: number;
    unitPrice: number;
    discountedPrice: number;
    discountType: DiscountType;
    discountValue: number;
  }>;
  globalDiscountType: DiscountType;
  globalDiscountValue: number;
  totalDiscount: number;
  grandTotal: number;
  customerName: string | null;
  idempotencyKey: string;
}

function getEffectiveProductDiscount(product: ProductItem): {
  type: DiscountType;
  value: number;
} {
  if (product.discountEnabled && product.discountAmount > 0) {
    return {
      type: product.discountType,
      value: product.discountValue,
    };
  }
  return { type: "NONE", value: 0 };
}

function extractVaFromSnapResult(result?: SnapResult): {
  bank?: string;
  vaNumber?: string;
} {
  if (!result) return {};
  const firstVa = result.va_numbers?.[0];
  if (firstVa?.va_number) {
    return { bank: firstVa.bank, vaNumber: firstVa.va_number };
  }
  if (result.permata_va_number) {
    return { bank: "permata", vaNumber: result.permata_va_number };
  }
  if (result.bill_key) {
    return {
      bank: "mandiri",
      vaNumber: result.biller_code
        ? `${result.biller_code}-${result.bill_key}`
        : result.bill_key,
    };
  }
  return {};
}

declare global {
  interface Window {
    snap?: {
      pay: (
        token: string,
        callbacks: {
          onSuccess?: (result: SnapResult) => void;
          onPending?: (result: SnapResult) => void;
          onError?: (result: SnapResult) => void;
          onClose?: () => void;
        },
      ) => void;
    };
  }
}

interface CartLine {
  product: ProductItem;
  quantity: number;
}

const paymentOptions: Array<{
  value: PaymentMethod;
  label: string;
  shortLabel: string;
  icon: typeof Banknote;
}> = [
  { value: "CASH", label: "Tunai (Cash)", shortLabel: "Cash", icon: Banknote },
  {
    value: "TRANSFER",
    label: "Transfer (Midtrans)",
    shortLabel: "Transfer",
    icon: Building2,
  },
];

function createIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `pos-${crypto.randomUUID()}`;
  }
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function PosPageClient() {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "ADMIN";
  const [storeSettingsOpen, setStoreSettingsOpen] = useState(false);
  const [storeSetting, setStoreSetting] = useState<{
    taxEnabled: boolean;
    taxRate: number;
    cashierMaxDiscountPercent: number;
    cashierMaxDiscountAmount: number;
  }>({
    taxEnabled: false,
    taxRate: 11,
    cashierMaxDiscountPercent: 20,
    cashierMaxDiscountAmount: 50_000,
  });

  // Katalog produk & kategori
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 180);
  const [selectedCategory, setSelectedCategory] = useState<string>("");

  // Keranjang belanja & pembayaran
  const [cart, setCart] = useState<CartLine[]>([]);
  const cartRef = useRef<CartLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [globalDiscount, setGlobalDiscount] = useState<{
    type: DiscountType;
    value: number;
  }>({ type: "NONE", value: 0 });
  const [globalDiscountDialogOpen, setGlobalDiscountDialogOpen] =
    useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [paidAmountInput, setPaidAmountInput] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [isManualTransfer, setIsManualTransfer] = useState(false);
  const [midtransLoading, setMidtransLoading] = useState(false);
  const midtransLoadingRef = useRef(false);
  const [midtransConfig, setMidtransConfig] = useState<MidtransConfigData | null>(
    null,
  );
  const [snapScriptError, setSnapScriptError] = useState(false);
  const [pendingMidtrans, setPendingMidtrans] =
    useState<PendingMidtransState | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    createIdempotencyKey(),
  );

  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Dialog Struk
  const [completedSale, setCompletedSale] = useState<SaleRecord | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const refreshCatalog = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    let active = true;

    async function loadMidtransSnapScript() {
      let resolvedSnapUrl =
        process.env.NEXT_PUBLIC_MIDTRANS_SNAP_URL?.trim() ||
        "https://app.sandbox.midtrans.com/snap/snap.js";
      let resolvedClientKey =
        process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY?.trim() || "";

      try {
        const cfg = await getMidtransConfig();
        if (!active) return;
        setMidtransConfig(cfg);
        if (!cfg.enabled) return;
        if (cfg.snapUrl) resolvedSnapUrl = cfg.snapUrl;
        if (cfg.clientKey) resolvedClientKey = cfg.clientKey;
      } catch {
        // Fallback ke env publik bila endpoint config belum merespons
        if (!active) return;
      }

      if (!resolvedClientKey || typeof document === "undefined") return;

      const existing = document.getElementById(
        "midtrans-snap-script",
      ) as HTMLScriptElement | null;
      if (existing) {
        if (
          existing.src === resolvedSnapUrl &&
          existing.getAttribute("data-client-key") === resolvedClientKey
        ) {
          return;
        }
        existing.remove();
      }

      const script = document.createElement("script");
      script.id = "midtrans-snap-script";
      script.src = resolvedSnapUrl;
      script.setAttribute("data-client-key", resolvedClientKey);
      script.async = true;
      script.onload = () => {
        if (active) setSnapScriptError(false);
      };
      script.onerror = () => {
        if (active) setSnapScriptError(true);
      };
      document.body.appendChild(script);
    }

    void loadMidtransSnapScript();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function fetchAllActiveProducts(): Promise<ProductItem[]> {
      const first = await listProducts({
        isActive: "true",
        productType: "FINISHED_GOOD",
        page: 1,
        pageSize: 100,
      });
      const all = [...first.products];
      const totalPages = first.meta.totalPages ?? 1;
      for (let p = 2; p <= totalPages; p += 1) {
        const next = await listProducts({
          isActive: "true",
          productType: "FINISHED_GOOD",
          page: p,
          pageSize: 100,
        });
        all.push(...next.products);
      }
      return all.filter((item) => item.productType !== "RAW_MATERIAL");
    }

    async function fetchAllActiveCategories(): Promise<CategoryItem[]> {
      const first = await listCategories({
        isActive: "true",
        page: 1,
        pageSize: 100,
      });
      const all = [...first.categories];
      const totalPages = first.meta.totalPages ?? 1;
      for (let p = 2; p <= totalPages; p += 1) {
        const next = await listCategories({
          isActive: "true",
          page: p,
          pageSize: 100,
        });
        all.push(...next.categories);
      }
      return all;
    }

    async function loadCatalog() {
      try {
        const [allProducts, allCategories, loadedStore] = await Promise.all([
          fetchAllActiveProducts(),
          fetchAllActiveCategories(),
          getStoreSetting(),
        ]);

        if (!active) return;
        setProducts(allProducts);
        setCategories(allCategories);
        if (loadedStore) {
          setStoreSetting({
            taxEnabled: Boolean(loadedStore.taxEnabled),
            taxRate: Number(loadedStore.taxRate),
            cashierMaxDiscountPercent: Number(
              loadedStore.cashierMaxDiscountPercent ?? 20,
            ),
            cashierMaxDiscountAmount: Number(
              loadedStore.cashierMaxDiscountAmount ?? 50_000,
            ),
          });
        }
        setLoadError(null);

        // Sinkronkan stok & konfigurasi diskon produk terbaru dari database.
        const map = new Map(allProducts.map((p) => [p.id, p]));
        const syncedCart = cartRef.current
          .map((line) => {
            const latest = map.get(line.product.id);
            if (!latest || latest.stock <= 0) return null;
            const nextQty = Math.min(line.quantity, latest.stock);
            return {
              product: latest,
              quantity: nextQty,
            };
          })
          .filter((item): item is CartLine => item !== null);
        cartRef.current = syncedCart;
        setCart(syncedCart);
      } catch (err) {
        if (!active) return;
        setLoadError(
          getApiErrorMessage(err, "Gagal memuat katalog produk POS."),
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadCatalog();

    return () => {
      active = false;
    };
  }, [refreshKey]);

  const filteredProducts = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return products.filter((item) => {
      if (selectedCategory && item.categoryId !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.barcode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [products, selectedCategory, debouncedSearch]);

  const cartQtyMap = useMemo(
    () => new Map(cart.map((line) => [line.product.id, line.quantity])),
    [cart],
  );

  const totalItemsCount = useMemo(
    () => cart.reduce((sum, line) => sum + line.quantity, 0),
    [cart],
  );

  const pricing = useMemo(
    () =>
      calculateOrderPricing({
        items: cart.map((line) => {
          const eff = getEffectiveProductDiscount(line.product);
          return {
            unitPrice: line.product.sellingPrice,
            quantity: line.quantity,
            discountType: eff.type,
            discountValue: eff.value,
          };
        }),
        globalDiscountType: globalDiscount.type,
        globalDiscountValue: globalDiscount.value,
        taxEnabled: storeSetting.taxEnabled,
        taxRate: storeSetting.taxRate,
      }),
    [
      cart,
      globalDiscount.type,
      globalDiscount.value,
      storeSetting.taxEnabled,
      storeSetting.taxRate,
    ],
  );
  const subtotal = pricing.subtotal;
  const itemDiscountTotal = pricing.itemDiscountTotal;
  const subtotalAfterItemDiscount = pricing.subtotalAfterItemDiscount;
  const globalDiscountAmount = pricing.globalDiscountAmount;
  const totalDiscount = pricing.totalDiscount;
  const subtotalAfterAllDiscounts = pricing.taxableAmount;
  const taxAmount = pricing.taxAmount;
  const grandTotal = pricing.totalAmount;
  const parsedPaidAmount = Number(paidAmountInput);
  const isPaidValidNumber =
    paidAmountInput.trim() !== "" && Number.isFinite(parsedPaidAmount);

  const cashChange =
    paymentMethod === "CASH" && isPaidValidNumber
      ? parsedPaidAmount - grandTotal
      : 0;
  const isCashShort =
    paymentMethod === "CASH" &&
    grandTotal > 0 &&
    (!isPaidValidNumber || parsedPaidAmount < grandTotal);
  const isNonCashMismatch =
    paymentMethod !== "CASH" &&
    grandTotal > 0 &&
    (!isPaidValidNumber || Math.abs(parsedPaidAmount - grandTotal) > 0.009);

  const resetIdempotency = () => {
    setIdempotencyKey(createIdempotencyKey());
    setCheckoutError(null);
  };

  const syncPaymentAfterCartChange = useCallback(
    (
      nextCart: CartLine[],
      nextGlobal: { type: DiscountType; value: number } = globalDiscount,
    ) => {
      if (nextCart.length === 0) {
        setGlobalDiscount({ type: "NONE", value: 0 });
        setPaidAmountInput("");
        setPaymentConfirmed(false);
        return;
      }

      const prelim = calculateOrderPricing({
        items: nextCart.map((line) => {
          const eff = getEffectiveProductDiscount(line.product);
          return {
            unitPrice: line.product.sellingPrice,
            quantity: line.quantity,
            discountType: eff.type,
            discountValue: eff.value,
          };
        }),
        globalDiscountType: "NONE",
        globalDiscountValue: 0,
        taxEnabled: storeSetting.taxEnabled,
        taxRate: storeSetting.taxRate,
      });

      let safeGlobal = nextGlobal;
      if (
        nextGlobal.type === "FIXED" &&
        nextGlobal.value > prelim.subtotalAfterItemDiscount
      ) {
        safeGlobal =
          prelim.subtotalAfterItemDiscount > 0
            ? { type: "FIXED", value: prelim.subtotalAfterItemDiscount }
            : { type: "NONE", value: 0 };
        setGlobalDiscount(safeGlobal);
      }

      const nextTotal = calculateOrderPricing({
        items: nextCart.map((line) => {
          const eff = getEffectiveProductDiscount(line.product);
          return {
            unitPrice: line.product.sellingPrice,
            quantity: line.quantity,
            discountType: eff.type,
            discountValue: eff.value,
          };
        }),
        globalDiscountType: safeGlobal.type,
        globalDiscountValue: safeGlobal.value,
        taxEnabled: storeSetting.taxEnabled,
        taxRate: storeSetting.taxRate,
      }).totalAmount;

      if (paymentMethod !== "CASH") {
        setPaidAmountInput(nextTotal > 0 ? String(nextTotal) : "");
        setPaymentConfirmed(false);
      }
    },
    [
      globalDiscount,
      paymentMethod,
      storeSetting.taxEnabled,
      storeSetting.taxRate,
    ],
  );

  function commitCart(
    nextCart: CartLine[],
    nextGlobal: { type: DiscountType; value: number } = globalDiscount,
  ) {
    cartRef.current = nextCart;
    setCart(nextCart);
    setPendingMidtrans(null);
    syncPaymentAfterCartChange(nextCart, nextGlobal);
    resetIdempotency();
  }

  function handleAddToCart(product: ProductItem) {
    if (product.productType === "RAW_MATERIAL") {
      toast({
        variant: "error",
        title: "Bahan baku tidak dijual di POS",
        description: `${product.name} adalah bahan baku produksi dan tidak dapat dijual melalui POS Kasir.`,
      });
      return;
    }

    if (product.stock <= 0) {
      toast({
        variant: "error",
        title: "Stok habis",
        description: `${product.name} sedang tidak memiliki stok tersedia.`,
      });
      return;
    }

    const prev = cartRef.current;
    const idx = prev.findIndex((line) => line.product.id === product.id);
    if (idx >= 0) {
      const current = prev[idx];
      if (current.quantity >= product.stock) {
        toast({
          variant: "error",
          title: "Batas stok tercapai",
          description: `Stok ${product.name} hanya tersisa ${product.stock} ${product.unit}.`,
        });
        return;
      }
      const nextCart = prev.map((line, i) =>
        i === idx ? { ...line, product, quantity: line.quantity + 1 } : line,
      );
      commitCart(nextCart);
      return;
    }

    commitCart([...prev, { product, quantity: 1 }]);
  }

  function handleUpdateQuantity(productId: string, delta: number) {
    const prev = cartRef.current;
    const target = prev.find((line) => line.product.id === productId);
    if (!target) return;

    const nextQty = target.quantity + delta;
    if (nextQty <= 0) {
      commitCart(prev.filter((line) => line.product.id !== productId));
      return;
    }

    if (nextQty > target.product.stock) {
      toast({
        variant: "error",
        title: "Stok tidak mencukupi",
        description: `Maksimal ${target.product.stock} ${target.product.unit} untuk ${target.product.name}.`,
      });
      return;
    }

    commitCart(
      prev.map((line) =>
        line.product.id === productId
          ? {
              ...line,
              quantity: nextQty,
            }
          : line,
      ),
    );
  }

  function handleApplyGlobalDiscount(
    discountType: DiscountType,
    discountValue: number,
  ) {
    const nextGlobal = { type: discountType, value: discountValue };
    setGlobalDiscount(nextGlobal);
    setPendingMidtrans(null);
    syncPaymentAfterCartChange(cartRef.current, nextGlobal);
    resetIdempotency();
  }

  function handleRemoveItem(productId: string) {
    commitCart(cartRef.current.filter((line) => line.product.id !== productId));
  }

  function handleClearCart() {
    cartRef.current = [];
    setCart([]);
    setGlobalDiscount({ type: "NONE", value: 0 });
    setPaidAmountInput("");
    setReferenceNumber("");
    setPaymentConfirmed(false);
    setPendingMidtrans(null);
    setIsManualTransfer(false);
    setCustomerName("");
    resetIdempotency();
  }

  function handleSelectPaymentMethod(method: PaymentMethod) {
    setPaymentMethod(method);
    setCheckoutError(null);
    setPaymentConfirmed(false);
    setPendingMidtrans(null);
    if (method !== "CASH") {
      setPaidAmountInput(grandTotal > 0 ? String(grandTotal) : "");
    } else {
      setPaidAmountInput("");
    }
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    const term = search.trim().toLowerCase();
    if (!term) return;

    const exact = products.find(
      (p) =>
        p.sku.toLowerCase() === term ||
        (p.barcode?.toLowerCase() ?? "") === term,
    );
    if (exact) {
      event.preventDefault();
      handleAddToCart(exact);
      setSearch("");
    }
  }

  async function finalizeSale(params: {
    method: PaymentMethod;
    paidAmount: number;
    reference: string | null;
    snapshot?: CheckoutSnapshot;
  }) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setCheckoutError(null);

    const snap = params.snapshot;
    const saleItems =
      snap?.items ??
      cart.map((line) => {
        const eff = getEffectiveProductDiscount(line.product);
        return {
          productId: line.product.id,
          quantity: line.quantity,
          unitPrice: line.product.sellingPrice,
          discountedPrice: line.product.discountedPrice,
          discountType: eff.type,
          discountValue: eff.value,
        };
      });
    const saleGlobalType = snap ? snap.globalDiscountType : globalDiscount.type;
    const saleGlobalValue = snap
      ? snap.globalDiscountValue
      : globalDiscount.value;
    const saleExpectedTotal = snap ? snap.grandTotal : grandTotal;
    const saleCustomer =
      snap !== undefined ? snap.customerName : customerName.trim() || null;
    const saleIdempotency = snap ? snap.idempotencyKey : idempotencyKey;

    try {
      const { sale } = await createSale({
        idempotencyKey: saleIdempotency,
        items: saleItems,
        paymentMethod: params.method,
        paidAmount: params.paidAmount,
        paymentConfirmed: true,
        referenceNumber: params.reference,
        globalDiscountType: saleGlobalType,
        globalDiscountValue: saleGlobalValue,
        expectedTotal: saleExpectedTotal,
        customerName: saleCustomer,
      });

      setCompletedSale(sale);
      setReceiptOpen(true);

      // Bersihkan keranjang & buat idempotency key baru untuk transaksi berikutnya.
      cartRef.current = [];
      setCart([]);
      setCustomerName("");
      setGlobalDiscount({ type: "NONE", value: 0 });
      setPaidAmountInput("");
      setReferenceNumber("");
      setPaymentConfirmed(false);
      setPendingMidtrans(null);
      setIsManualTransfer(false);
      setIdempotencyKey(createIdempotencyKey());
      refreshCatalog();

      toast({
        variant: "success",
        title: "Transaksi berhasil",
        description: `Struk ${sale.invoiceNumber} (${formatCurrency(sale.totalAmount)}) tersimpan.`,
      });
    } catch (err) {
      const message = getApiErrorMessage(
        err,
        "Transaksi gagal diproses. Periksa stok dan nominal pembayaran.",
      );
      setCheckoutError(message);
      toast({
        variant: "error",
        title: "Transaksi ditolak",
        description: message,
      });
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function openSnapModal(params: {
    token: string;
    orderId: string;
    redirectUrl?: string;
    snapshot: CheckoutSnapshot;
  }) {
    const { token, orderId, redirectUrl, snapshot } = params;

    if (typeof window === "undefined" || !window.snap) {
      setPendingMidtrans({
        orderId,
        snapToken: token,
        redirectUrl,
        expectedAmount: snapshot.grandTotal,
      });

      if (redirectUrl) {
        window.open(redirectUrl, "_blank", "noopener,noreferrer");
        toast({
          variant: "info",
          title: "Halaman Midtrans Dibuka",
          description:
            "Popup Snap tidak tersedia, halaman Midtrans dibuka di tab baru. Klik 'Cek Status' setelah pelanggan selesai transfer.",
        });
      } else {
        setCheckoutError(
          "Script Midtrans Snap belum dimuat. Periksa koneksi internet Anda lalu muat ulang halaman.",
        );
      }
      return;
    }

    window.snap.pay(token, {
      onSuccess: (result: SnapResult) => {
        const refNo = result?.transaction_id || result?.order_id || orderId;
        void finalizeSale({
          method: "TRANSFER",
          paidAmount: snapshot.grandTotal,
          reference: refNo,
          snapshot,
        });
      },
      onPending: (result: SnapResult) => {
        const vaInfo = extractVaFromSnapResult(result);

        setPendingMidtrans({
          orderId,
          snapToken: token,
          redirectUrl,
          expectedAmount: snapshot.grandTotal,
          transactionId: result?.transaction_id,
          paymentType: result?.payment_type,
          vaNumber: vaInfo.vaNumber,
          bank: vaInfo.bank,
        });

        toast({
          variant: "info",
          title: "Menunggu Pembayaran Midtrans",
          description: vaInfo.vaNumber
            ? `VA ${(vaInfo.bank || "Bank").toUpperCase()}: ${vaInfo.vaNumber}. Klik 'Cek Status' setelah pelanggan selesai membayar.`
            : result?.payment_type
              ? `Pembayaran ${result.payment_type.toUpperCase()} (${orderId}) menunggu diselesaikan. Klik 'Cek Status' setelah dibayar.`
              : `Order ID ${orderId}. Silakan selesaikan pembayaran pada Midtrans.`,
        });
      },
      onError: (result: SnapResult) => {
        const statusMessage =
          result?.status_message || "Pembayaran gagal diproses oleh Midtrans.";
        setCheckoutError(statusMessage);
        setPendingMidtrans(null);
        toast({
          variant: "error",
          title: "Pembayaran Midtrans Gagal",
          description: statusMessage,
        });
      },
      onClose: () => {
        // Jika kasir/pelanggan menutup Snap dengan tombol X setelah memilih bank VA,
        // Snap menembakkan onClose (bukan onPending). Cek status ke Midtrans agar VA tidak hilang.
        void (async () => {
          try {
            const st = await checkMidtransStatus(orderId);
            if (
              st.isPaid ||
              st.transactionStatus === "settlement" ||
              st.transactionStatus === "capture"
            ) {
              toast({
                variant: "success",
                title: "Pembayaran Terverifikasi",
                description: `Midtrans mengonfirmasi status ${st.transactionStatus}. Menyimpan transaksi...`,
              });
              await finalizeSale({
                method: "TRANSFER",
                paidAmount: snapshot.grandTotal,
                reference: st.transactionId || orderId,
                snapshot,
              });
              return;
            }

            if (st.transactionStatus === "pending") {
              setPendingMidtrans({
                orderId,
                snapToken: token,
                redirectUrl,
                expectedAmount: snapshot.grandTotal,
                transactionId: st.transactionId,
                paymentType: st.paymentType,
                vaNumber: st.vaNumber,
                bank: st.bank,
              });
              toast({
                variant: "info",
                title: "Menunggu Pembayaran Midtrans",
                description: st.vaNumber
                  ? `Nomor VA ${(st.bank || "Bank").toUpperCase()} (${st.vaNumber}) telah dibuat. Klik 'Cek Status' setelah pembayaran selesai.`
                  : st.paymentType
                    ? `Pembayaran ${st.paymentType.toUpperCase()} (${orderId}) berstatus pending. Klik 'Cek Status' untuk verifikasi.`
                    : `Order ID ${orderId} berstatus pending. Klik 'Cek Status' untuk verifikasi.`,
              });
              return;
            }

            toast({
              variant: "info",
              title: "Jendela Pembayaran Ditutup",
              description:
                "Jendela Snap ditutup sebelum memilih bank. Anda dapat membuka kembali kapan saja.",
            });
          } catch {
            toast({
              variant: "info",
              title: "Jendela Pembayaran Ditutup",
              description:
                "Jendela Snap ditutup. Kasir dapat mencoba kembali pembayaran.",
            });
          }
        })();
      },
    });
  }

  async function startMidtransPayment() {
    if (
      midtransLoadingRef.current ||
      midtransLoading ||
      submitting ||
      cart.length === 0
    ) {
      return;
    }

    if (midtransConfig && !midtransConfig.enabled) {
      const msg =
        "Midtrans belum dikonfigurasikan pada server (MIDTRANS_SERVER_KEY / MIDTRANS_CLIENT_KEY kosong). Gunakan mode transfer manual di bawah.";
      setCheckoutError(msg);
      toast({
        variant: "error",
        title: "Midtrans belum aktif",
        description: msg,
      });
      return;
    }

    const snapshot: CheckoutSnapshot = {
      items: cart.map((line) => {
        const eff = getEffectiveProductDiscount(line.product);
        return {
          productId: line.product.id,
          quantity: line.quantity,
          unitPrice: line.product.sellingPrice,
          discountedPrice: line.product.discountedPrice,
          discountType: eff.type,
          discountValue: eff.value,
        };
      }),
      globalDiscountType: globalDiscount.type,
      globalDiscountValue: globalDiscount.value,
      totalDiscount,
      grandTotal,
      customerName: customerName.trim() || null,
      idempotencyKey,
    };

    midtransLoadingRef.current = true;
    setMidtransLoading(true);
    setCheckoutError(null);

    try {
      const res = await createMidtransSnapToken({
        grossAmount: snapshot.grandTotal,
        discount: snapshot.totalDiscount,
        items: cart.map((line) => ({
          id: line.product.id,
          name: line.product.name,
          quantity: line.quantity,
          price: line.product.sellingPrice,
        })),
        customerName: snapshot.customerName || undefined,
      });

      midtransLoadingRef.current = false;
      setMidtransLoading(false);

      openSnapModal({
        token: res.token,
        orderId: res.orderId,
        redirectUrl: res.redirectUrl,
        snapshot,
      });
    } catch (err) {
      midtransLoadingRef.current = false;
      setMidtransLoading(false);
      const message = getApiErrorMessage(
        err,
        "Gagal membuat transaksi Midtrans. Periksa konfigurasi Midtrans.",
      );
      setCheckoutError(message);
      toast({
        variant: "error",
        title: "Gagal Membuka Midtrans",
        description: message,
      });
    }
  }

  async function handleCheckStatus() {
    if (!pendingMidtrans || checkingStatus || submitting) return;
    setCheckingStatus(true);
    setCheckoutError(null);
    try {
      const res = await checkMidtransStatus(pendingMidtrans.orderId);
      if (
        res.isPaid ||
        res.transactionStatus === "settlement" ||
        res.transactionStatus === "capture"
      ) {
        toast({
          variant: "success",
          title: "Pembayaran Berhasil Terverifikasi",
          description: `Midtrans mengonfirmasi status ${res.transactionStatus}. Menyelesaikan transaksi...`,
        });
        await finalizeSale({
          method: "TRANSFER",
          paidAmount: pendingMidtrans.expectedAmount,
          reference: res.transactionId || pendingMidtrans.orderId,
        });
      } else if (res.transactionStatus === "pending") {
        setPendingMidtrans((prev) =>
          prev
            ? {
                ...prev,
                transactionId: res.transactionId ?? prev.transactionId,
                paymentType: res.paymentType ?? prev.paymentType,
                bank: res.bank ?? prev.bank,
                vaNumber: res.vaNumber ?? prev.vaNumber,
              }
            : prev,
        );
        toast({
          variant: "info",
          title: "Status Masih Pending",
          description:
            "Pelanggan belum menyelesaikan transfer ke Virtual Account.",
        });
      } else if (res.transactionStatus === "not_found") {
        toast({
          variant: "info",
          title: "Bank Belum Dipilih",
          description:
            "Pelanggan belum memilih bank Virtual Account di popup Midtrans. Klik 'Buka Ulang Snap'.",
        });
      } else if (
        res.transactionStatus === "expire" ||
        res.transactionStatus === "cancel" ||
        res.transactionStatus === "deny" ||
        res.transactionStatus === "failure"
      ) {
        setPendingMidtrans(null);
        const msg = `Transaksi Midtrans berstatus "${res.transactionStatus}". Silakan klik bayar untuk membuat tagihan Virtual Account baru.`;
        setCheckoutError(msg);
        toast({
          variant: "error",
          title: `Pembayaran ${res.transactionStatus.toUpperCase()}`,
          description: msg,
        });
      } else {
        toast({
          variant: "info",
          title: `Status: ${res.transactionStatus}`,
          description:
            res.statusMessage ||
            `Transaksi Midtrans berstatus ${res.transactionStatus}.`,
        });
      }
    } catch (err) {
      toast({
        variant: "error",
        title: "Gagal Cek Status",
        description: getApiErrorMessage(
          err,
          "Tidak dapat mengecek status ke Midtrans.",
        ),
      });
    } finally {
      setCheckingStatus(false);
    }
  }

  async function handleCheckout(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      submittingRef.current ||
      submitting ||
      midtransLoading ||
      cart.length === 0
    ) {
      return;
    }

    setCheckoutError(null);

    if (grandTotal <= 0) {
      setCheckoutError("Total transaksi harus lebih dari Rp 0.");
      return;
    }

    if (paymentMethod === "CASH") {
      if (!isPaidValidNumber || parsedPaidAmount <= 0) {
        setCheckoutError("Masukkan nominal pembayaran yang valid.");
        return;
      }

      if (parsedPaidAmount < grandTotal) {
        setCheckoutError(
          `Uang diterima kurang ${formatCurrency(grandTotal - parsedPaidAmount)}.`,
        );
        return;
      }

      await finalizeSale({
        method: "CASH",
        paidAmount: parsedPaidAmount,
        reference: null,
      });
      return;
    }

    if (paymentMethod === "TRANSFER") {
      if (isManualTransfer) {
        if (!isPaidValidNumber || parsedPaidAmount <= 0) {
          setCheckoutError("Masukkan nominal transfer yang valid.");
          return;
        }
        if (Math.abs(parsedPaidAmount - grandTotal) > 0.009) {
          setCheckoutError(
            `Nominal transfer harus sama persis dengan total (${formatCurrency(grandTotal)}).`,
          );
          return;
        }
        if (!paymentConfirmed) {
          setCheckoutError(
            "Centang konfirmasi manual kasir bahwa transfer telah diterima sebelum memproses transaksi.",
          );
          return;
        }
        await finalizeSale({
          method: "TRANSFER",
          paidAmount: grandTotal,
          reference: referenceNumber.trim() || null,
        });
        return;
      }

      // Default: Midtrans Snap Virtual Account transfer
      await startMidtransPayment();
    }
  }

  const canCheckout =
    cart.length > 0 &&
    grandTotal > 0 &&
    !submitting &&
    !midtransLoading &&
    (paymentMethod === "CASH"
      ? !isCashShort
      : isManualTransfer
        ? paymentConfirmed && !isNonCashMismatch
        : true);

  return (
    <div className="space-y-4">
      <PageHeader
        title="POS Kasir"
        eyebrow="GANZU BAKERY · Point of Sale"
        description="Pilih produk, atur jumlah, lalu selesaikan pembayaran. Alur transaksi dibuat ringkas agar kasir tetap cepat."
        badge={
          <Badge variant={storeSetting.taxEnabled ? "success" : "muted"}>
            {storeSetting.taxEnabled
              ? `PPN Aktif ${formatTaxRate(storeSetting.taxRate)}%`
              : "PPN Nonaktif"}
          </Badge>
        }
        actions={
          <>
            {isAdmin ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setStoreSettingsOpen(true)}
              >
                <Store aria-hidden="true" />
                Pengaturan Toko &amp; PPN
              </Button>
            ) : null}
            {completedSale ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setReceiptOpen(true)}
              >
                <CheckCircle2 className="text-success" aria-hidden="true" />
                Struk Terakhir
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={refreshCatalog}
              disabled={loading}
            >
              {loading ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw aria-hidden="true" />
              )}
              Segarkan
            </Button>
          </>
        }
      />

      {loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat katalog POS</AlertTitle>
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      ) : null}

      {/* Main 2-Column POS Layout */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* LEFT: Katalog Produk Grid */}
        <section className="min-w-0 space-y-4">
          {/* Search & kategori — menempel di bawah topbar 72px */}
          <div className="sticky top-[72px] z-10 scroll-mt-24 bg-background/95 py-2 backdrop-blur-sm">
            <div className="space-y-3 rounded-xl border border-border bg-card p-3 shadow-[var(--shadow-card)]">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="pos-product-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Cari nama produk, SKU, atau scan barcode lalu tekan Enter..."
                  className="h-10 pl-9 pr-9"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("")}
                  className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedCategory === ""
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  Semua
                  <span className="ml-1.5 opacity-70 tabular-nums">
                    {products.length}
                  </span>
                </button>
                {categories.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Product Grid Cards */}
          {loading ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-[224px] rounded-lg" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <EmptyState
              icon={Croissant}
              title="Produk tidak ditemukan"
              description="Coba kata kunci lain atau pilih kategori Semua."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {filteredProducts.map((product) => {
                const isOutOfStock = product.stock <= 0;
                const inCartQty = cartQtyMap.get(product.id) ?? 0;

                return (
                  <button
                    key={product.id}
                    type="button"
                    disabled={isOutOfStock}
                    onClick={() => handleAddToCart(product)}
                    className={`group relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card text-left transition-all duration-150 ${
                      isOutOfStock
                        ? "cursor-not-allowed opacity-60 grayscale-[35%]"
                        : inCartQty > 0
                          ? "border-primary/75 ring-1 ring-primary/25 shadow-[var(--shadow-card)]"
                          : "border-border hover:border-primary/45 hover:shadow-[var(--shadow-card)]"
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-border/70 bg-muted/30">
                      <ProductImage
                        imageUrl={product.imageUrl}
                        name={product.name}
                        categoryName={product.category.name}
                        variant="card"
                        className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />

                      <span
                        className={`absolute right-2 top-2 rounded-md px-2 py-0.5 text-[10px] font-semibold shadow-xs tabular-nums ${
                          isOutOfStock
                            ? "bg-danger text-white"
                            : product.isLowStock
                              ? "bg-warning text-white"
                              : "bg-card/95 text-foreground ring-1 ring-border/80 backdrop-blur-[2px]"
                        }`}
                      >
                        {isOutOfStock
                          ? "Habis"
                          : `Stok ${formatNumber(product.stock)}`}
                      </span>

                      {inCartQty > 0 ? (
                        <span className="absolute left-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-md bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground shadow-sm tabular-nums">
                          {inCartQty}
                        </span>
                      ) : product.discountEnabled && product.discountAmount > 0 ? (
                        <span className="absolute left-2 top-2 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm tabular-nums">
                          Diskon{" "}
                          {product.discountType === "PERCENTAGE"
                            ? `${product.discountValue}%`
                            : formatCurrency(product.discountValue)}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                            {product.category.name}
                          </p>
                          <p className="shrink-0 font-mono text-[10px] text-muted-foreground/90">
                            {product.sku}
                          </p>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[13px] font-semibold leading-snug text-foreground">
                          {product.name}
                        </p>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/70 pt-2">
                        {product.discountEnabled && product.discountAmount > 0 ? (
                          <div className="min-w-0 tabular-nums">
                            <span className="block text-[11px] text-muted-foreground line-through">
                              {formatCurrency(product.sellingPrice)}
                            </span>
                            <span className="block text-[14px] font-semibold text-success">
                              {formatCurrency(product.discountedPrice)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[14px] font-semibold text-foreground tabular-nums">
                            {formatCurrency(product.sellingPrice)}
                          </span>
                        )}
                        <span
                          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center gap-1 rounded-md text-[11px] font-semibold transition-colors sm:w-auto sm:px-2 ${
                            isOutOfStock
                              ? "bg-muted text-muted-foreground"
                              : "bg-primary/[0.08] text-primary group-hover:bg-primary group-hover:text-primary-foreground"
                          }`}
                        >
                          <Plus className="size-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">Tambah</span>
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT: Keranjang Belanja & Panel Pembayaran */}
        <aside className="xl:sticky xl:top-[88px] xl:self-start">
          <form
            onSubmit={handleCheckout}
            noValidate
            className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)]"
          >
            {/* Cart Header */}
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                  <ShoppingCart className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-[13px] font-semibold">Keranjang Belanja</h3>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {formatNumber(totalItemsCount)} item · {cart.length} produk
                  </p>
                </div>
              </div>
              {cart.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                  onClick={handleClearCart}
                  disabled={submitting}
                >
                  Kosongkan
                </Button>
              ) : null}
            </div>

            {/* Cart Items */}
            <div className="max-h-[38vh] overflow-y-auto px-4">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-9 text-center">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <ShoppingBag className="size-4" aria-hidden="true" />
                  </span>
                  <p className="mt-2.5 text-xs font-medium text-foreground">
                    Keranjang masih kosong
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Klik produk di samping untuk mulai transaksi.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {cart.map((line, index) => {
                    const pricedLine = pricing.items[index];
                    const grossLine =
                      pricedLine?.grossSubtotal ??
                      line.product.sellingPrice * line.quantity;
                    const itemDisc = pricedLine?.discountAmount ?? 0;
                    const netLine = pricedLine?.netSubtotal ?? grossLine;
                    const hasItemDisc = itemDisc > 0;
                    const effDisc = getEffectiveProductDiscount(line.product);

                    return (
                      <div
                        key={line.product.id}
                        className="space-y-1.5 py-3"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-foreground">
                              {line.product.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                              {hasItemDisc ? (
                                <>
                                  <span className="line-through opacity-70">
                                    {formatCurrency(line.product.sellingPrice)}
                                  </span>{" "}
                                  <span className="font-medium text-success">
                                    {formatCurrency(line.product.discountedPrice)}
                                  </span>
                                </>
                              ) : (
                                formatCurrency(line.product.sellingPrice)
                              )}{" "}
                              × {line.quantity} ={" "}
                              {hasItemDisc ? (
                                <>
                                  <span className="line-through opacity-70">
                                    {formatCurrency(grossLine)}
                                  </span>{" "}
                                  <strong className="text-foreground">
                                    {formatCurrency(netLine)}
                                  </strong>
                                </>
                              ) : (
                                <strong className="text-foreground">
                                  {formatCurrency(grossLine)}
                                </strong>
                              )}
                            </p>
                            {hasItemDisc ? (
                              <p className="mt-0.5 text-[10.5px] font-medium text-success tabular-nums">
                                Diskon produk (
                                {formatDiscountBadge(
                                  effDisc.type,
                                  effDisc.value,
                                )}
                                ): -{formatCurrency(itemDisc)}
                              </p>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              className="size-7"
                              disabled={submitting}
                              onClick={() =>
                                handleUpdateQuantity(line.product.id, -1)
                              }
                              aria-label={`Kurangi ${line.product.name}`}
                            >
                              <Minus className="size-3" aria-hidden="true" />
                            </Button>
                            <span className="w-6 text-center text-xs font-semibold tabular-nums">
                              {line.quantity}
                            </span>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              className="size-7"
                              disabled={
                                submitting || line.quantity >= line.product.stock
                              }
                              onClick={() =>
                                handleUpdateQuantity(line.product.id, 1)
                              }
                              aria-label={`Tambah ${line.product.name}`}
                            >
                              <Plus className="size-3" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              className="size-7 text-muted-foreground hover:text-danger"
                              disabled={submitting}
                              onClick={() => handleRemoveItem(line.product.id)}
                              aria-label={`Hapus ${line.product.name}`}
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Ringkasan & Pembayaran */}
            <div className="space-y-3.5 border-t border-border bg-muted/25 p-4">
              {/* Pelanggan & Diskon Transaksi (Global) */}
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <Label
                    htmlFor="pos-customer"
                    className="text-[11px] text-muted-foreground"
                  >
                    Pelanggan (opsional)
                  </Label>
                  <Input
                    id="pos-customer"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Umum / Nama"
                    maxLength={100}
                    className="h-8 text-xs"
                    disabled={submitting}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">
                      Diskon Transaksi (Global)
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground tabular-nums">
                      {globalDiscountAmount > 0
                        ? `${formatDiscountBadge(globalDiscount.type, globalDiscount.value)} · -${formatCurrency(globalDiscountAmount)}`
                        : "Belum ada diskon global"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {globalDiscountAmount > 0 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[11px] text-destructive hover:text-destructive"
                        disabled={submitting || cart.length === 0}
                        onClick={() => handleApplyGlobalDiscount("NONE", 0)}
                      >
                        Hapus
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      id="pos-global-discount-btn"
                      className="h-7 px-2.5 text-[11px]"
                      disabled={submitting || cart.length === 0}
                      onClick={() => setGlobalDiscountDialogOpen(true)}
                    >
                      <Tag className="size-3" aria-hidden="true" />
                      {globalDiscountAmount > 0 ? "Ubah" : "Atur Diskon"}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Totals */}
              <div className="space-y-1 rounded-xl border bg-card p-3 text-xs tabular-nums">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal Awal</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>

                {itemDiscountTotal > 0 ? (
                  <div className="space-y-0.5 rounded-md bg-success/[0.06] px-2 py-1.5">
                    {cart.map((line, index) => {
                      const dAmt = pricing.items[index]?.discountAmount ?? 0;
                      if (dAmt <= 0) return null;
                      const effDisc = getEffectiveProductDiscount(line.product);
                      return (
                        <div
                          key={line.product.id}
                          className="flex justify-between gap-2 text-[11px] text-success"
                        >
                          <span className="truncate">
                            • {line.product.name} (
                            {formatDiscountBadge(effDisc.type, effDisc.value)}
                            )
                          </span>
                          <span className="shrink-0">
                            -{formatCurrency(dAmt)}
                          </span>
                        </div>
                      );
                    })}
                    <div className="flex justify-between border-t border-success/20 pt-0.5 font-medium text-success">
                      <span>Total Diskon Produk</span>
                      <span>-{formatCurrency(itemDiscountTotal)}</span>
                    </div>
                  </div>
                ) : null}

                {globalDiscountAmount > 0 ? (
                  <div className="flex justify-between text-success">
                    <span>
                      Diskon Transaksi (
                      {formatDiscountBadge(
                        globalDiscount.type,
                        globalDiscount.value,
                      )}
                      )
                    </span>
                    <span>-{formatCurrency(globalDiscountAmount)}</span>
                  </div>
                ) : null}

                {totalDiscount > 0 ? (
                  <div className="flex justify-between border-t border-dashed border-border pt-1 font-medium text-foreground">
                    <span>Subtotal Setelah Diskon</span>
                    <span>{formatCurrency(subtotalAfterAllDiscounts)}</span>
                  </div>
                ) : null}

                {storeSetting.taxEnabled ? (
                  <div className="flex justify-between text-muted-foreground">
                    <span>PPN ({formatTaxRate(storeSetting.taxRate)}%)</span>
                    <span>{formatCurrency(taxAmount)}</span>
                  </div>
                ) : null}

                <div className="flex items-center justify-between border-t pt-2 text-base font-bold text-foreground">
                  <span>Total Pembayaran</span>
                  <span className="text-primary">
                    {formatCurrency(grandTotal)}
                  </span>
                </div>
              </div>

              {/* Metode Pembayaran */}
              <div className="space-y-1.5">
                <Label className="text-[11px] text-muted-foreground">
                  Metode Pembayaran
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  {paymentOptions.map((opt) => {
                    const active = paymentMethod === opt.value;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={submitting || midtransLoading}
                        onClick={() => handleSelectPaymentMethod(opt.value)}
                        className={`flex items-center justify-center gap-2 rounded-xl border p-2.5 text-xs font-semibold transition-all ${
                          active
                            ? "border-primary bg-primary text-primary-foreground shadow-xs"
                            : "border-border bg-card text-foreground hover:bg-secondary/60"
                        }`}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        <span>{opt.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Panel Detail Pembayaran Sesuai Metode */}
              {paymentMethod === "CASH" ? (
                /* Mode Tunai / Cash */
                <div className="space-y-1.5">
                  <Label
                    htmlFor="pos-paid-amount"
                    className="text-[11px] text-muted-foreground"
                  >
                    Uang Diterima (Rp)
                  </Label>
                  <Input
                    id="pos-paid-amount"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={paidAmountInput}
                    onChange={(e) => {
                      setPaidAmountInput(e.target.value);
                      setCheckoutError(null);
                    }}
                    placeholder={grandTotal > 0 ? String(grandTotal) : "0"}
                    className="font-semibold tabular-nums"
                    disabled={submitting || cart.length === 0}
                  />

                  {grandTotal > 0 ? (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setPaidAmountInput(String(grandTotal))}
                        className="rounded-md border bg-card px-2 py-1 text-[11px] font-medium text-primary hover:bg-secondary"
                      >
                        Uang Pas
                      </button>
                      {[20000, 50000, 100000].map((denom) => (
                        <button
                          key={denom}
                          type="button"
                          onClick={() => setPaidAmountInput(String(denom))}
                          className="rounded-md border bg-card px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                          {formatCurrency(denom)}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {/* Kembalian / Peringatan Kurang */}
                  {cart.length > 0 && isPaidValidNumber ? (
                    <div
                      className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold tabular-nums ${
                        cashChange < 0
                          ? "bg-danger/10 text-danger"
                          : "bg-success/10 text-success"
                      }`}
                    >
                      <span>
                        {cashChange < 0 ? "Pembayaran Kurang" : "Kembalian"}
                      </span>
                      <span>{formatCurrency(Math.abs(cashChange))}</span>
                    </div>
                  ) : null}
                </div>
              ) : (
                /* Mode Transfer (Midtrans Virtual Account) */
                <div className="space-y-2.5">
                  {!isManualTransfer ? (
                    <>
                      {/* Midtrans Snap Card */}
                      <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-semibold text-primary">
                            Midtrans Payment Gateway
                          </span>
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                            VA Lengkap · QRIS · E-Wallet
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                          Klik tombol di bawah untuk menampilkan popup Midtrans
                          Snap (Virtual Account bank lengkap, QRIS, & dompet
                          digital).
                        </p>
                        {midtransConfig && !midtransConfig.enabled ? (
                          <p className="mt-2 rounded-lg border border-warning/25 bg-warning/10 px-2.5 py-1.5 text-[11px] leading-4 text-[#8a5f24]">
                            Kunci Midtrans belum aktif di server. Gunakan opsi
                            transfer manual di bawah.
                          </p>
                        ) : snapScriptError ? (
                          <p className="mt-2 rounded-lg border border-warning/25 bg-warning/10 px-2.5 py-1.5 text-[11px] leading-4 text-[#8a5f24]">
                            Popup Snap diblokir browser/jaringan; saat bayar,
                            halaman Midtrans akan dibuka di tab baru.
                          </p>
                        ) : null}
                      </div>

                      {/* Pending Midtrans State Card */}
                      {pendingMidtrans ? (
                        <div className="space-y-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#8a5f24]">
                              Menunggu Pembayaran
                            </span>
                            <span className="font-mono text-[11px] text-[#8a5f24]/80">
                              {pendingMidtrans.orderId}
                            </span>
                          </div>

                          {pendingMidtrans.vaNumber ? (
                            <div className="rounded-lg bg-background/80 p-2 text-center">
                              <p className="text-[10px] uppercase text-muted-foreground">
                                No. Virtual Account (
                                {(pendingMidtrans.bank || "Bank").toUpperCase()})
                              </p>
                              <p className="font-mono text-base font-bold tracking-wider text-foreground">
                                {pendingMidtrans.vaNumber}
                              </p>
                            </div>
                          ) : pendingMidtrans.paymentType ? (
                            <div className="rounded-lg bg-background/80 p-2 text-center">
                              <p className="text-[10px] uppercase text-muted-foreground">
                                Kanal Pembayaran Dipilih
                              </p>
                              <p className="font-mono text-sm font-bold uppercase text-foreground">
                                {pendingMidtrans.paymentType.replace(/_/g, " ")}
                              </p>
                            </div>
                          ) : null}

                          <div className="grid grid-cols-2 gap-1.5 pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs"
                              disabled={checkingStatus || submitting}
                              onClick={() => void handleCheckStatus()}
                            >
                              {checkingStatus ? (
                                <LoaderCircle
                                  className="animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <RefreshCw aria-hidden="true" />
                              )}
                              Cek Status
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs"
                              disabled={submitting}
                              onClick={() =>
                                openSnapModal({
                                  token: pendingMidtrans.snapToken,
                                  orderId: pendingMidtrans.orderId,
                                  redirectUrl: pendingMidtrans.redirectUrl,
                                  snapshot: {
                                    items: cart.map((line) => ({
                                      productId: line.product.id,
                                      quantity: line.quantity,
                                      discountType: line.discountType,
                                      discountValue: line.discountValue,
                                    })),
                                    globalDiscountType: globalDiscount.type,
                                    globalDiscountValue: globalDiscount.value,
                                    totalDiscount,
                                    grandTotal: pendingMidtrans.expectedAmount,
                                    customerName: customerName.trim() || null,
                                    idempotencyKey,
                                  },
                                })
                              }
                            >
                              <ExternalLink aria-hidden="true" />
                              Buka Ulang Snap
                            </Button>
                          </div>

                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-8 w-full text-xs"
                            disabled={submitting || checkingStatus}
                            onClick={() => {
                              void finalizeSale({
                                method: "TRANSFER",
                                paidAmount: pendingMidtrans.expectedAmount,
                                reference:
                                  pendingMidtrans.transactionId ||
                                  pendingMidtrans.orderId,
                              });
                            }}
                          >
                            Konfirmasi Terima Manual
                          </Button>
                        </div>
                      ) : null}

                      {/* Manual Transfer Fallback Toggle */}
                      <div className="text-right">
                        <button
                          type="button"
                          onClick={() => setIsManualTransfer(true)}
                          className="text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                        >
                          Gunakan transfer manual tanpa Midtrans
                        </button>
                      </div>
                    </>
                  ) : (
                    /* Manual Transfer Mode */
                    <div className="space-y-2 rounded-xl border border-secondary bg-secondary/30 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-foreground">
                          Transfer Bank Manual
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsManualTransfer(false)}
                          className="text-[10px] text-primary hover:underline"
                        >
                          Gunakan Midtrans Snap
                        </button>
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="pos-manual-ref"
                          className="text-[10px] text-muted-foreground"
                        >
                          No. Referensi / Bukti Transfer (opsional)
                        </Label>
                        <Input
                          id="pos-manual-ref"
                          value={referenceNumber}
                          onChange={(e) => setReferenceNumber(e.target.value)}
                          placeholder="Misal: TRF-123456 / Bukti m-Banking"
                          maxLength={100}
                          className="h-8 text-xs"
                          disabled={submitting}
                        />
                      </div>

                      <label className="flex cursor-pointer items-start gap-2 rounded-lg border bg-background/80 p-2 text-[11px] leading-4">
                        <input
                          type="checkbox"
                          checked={paymentConfirmed}
                          onChange={(e) => {
                            setPaymentConfirmed(e.target.checked);
                            setCheckoutError(null);
                          }}
                          disabled={submitting}
                          className="mt-0.5 size-3.5 accent-primary"
                        />
                        <span>
                          <strong>Konfirmasi kasir:</strong> Saya telah memeriksa
                          langsung bukti transfer masuk sebesar{" "}
                          <strong>{formatCurrency(grandTotal)}</strong>.
                        </span>
                      </label>
                    </div>
                  )}
                </div>
              )}

              {checkoutError ? (
                <Alert variant="destructive" className="py-2.5">
                  <AlertDescription className="text-xs">
                    {checkoutError}
                  </AlertDescription>
                </Alert>
              ) : null}

              <Button
                type="submit"
                size="lg"
                className="w-full font-semibold"
                disabled={!canCheckout}
              >
                {submitting || midtransLoading ? (
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                ) : paymentMethod === "TRANSFER" && !isManualTransfer ? (
                  <Building2 aria-hidden="true" />
                ) : (
                  <CheckCircle2 aria-hidden="true" />
                )}
                {submitting
                  ? "Memproses Transaksi..."
                  : midtransLoading
                    ? "Membuka Midtrans Snap..."
                    : paymentMethod === "TRANSFER" && !isManualTransfer
                      ? `Bayar via Transfer Midtrans · ${formatCurrency(grandTotal)}`
                      : `Bayar & Cetak Struk · ${formatCurrency(grandTotal)}`}
              </Button>
            </div>
          </form>
        </aside>
      </div>

      {/* Thermal Receipt Dialog */}
      <ReceiptDialog
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        sale={completedSale}
      />

      {isAdmin ? (
        <StoreSettingsDialog
          open={storeSettingsOpen}
          onOpenChange={setStoreSettingsOpen}
          onSaved={(updated) => {
            setStoreSetting({
              taxEnabled: updated.taxEnabled,
              taxRate: updated.taxRate,
              cashierMaxDiscountPercent: updated.cashierMaxDiscountPercent,
              cashierMaxDiscountAmount: updated.cashierMaxDiscountAmount,
            });
            setPendingMidtrans(null);
            if (paymentMethod !== "CASH" && cartRef.current.length > 0) {
              const nextTotal = calculateOrderPricing({
                items: cartRef.current.map((line) => {
                  const eff = getEffectiveProductDiscount(line.product);
                  return {
                    unitPrice: line.product.sellingPrice,
                    quantity: line.quantity,
                    discountType: eff.type,
                    discountValue: eff.value,
                  };
                }),
                globalDiscountType: globalDiscount.type,
                globalDiscountValue: globalDiscount.value,
                taxEnabled: updated.taxEnabled,
                taxRate: updated.taxRate,
              }).totalAmount;
              setPaidAmountInput(nextTotal > 0 ? String(nextTotal) : "");
              setPaymentConfirmed(false);
            }
          }}
        />
      ) : null}

      {/* Dialog Diskon Transaksi (Global) */}
      <DiscountDialog
        open={globalDiscountDialogOpen}
        onOpenChange={setGlobalDiscountDialogOpen}
        title="Diskon Transaksi (Global)"
        subtitle={`Dihitung dari subtotal setelah diskon produk (${formatCurrency(subtotalAfterItemDiscount)})`}
        baseAmount={subtotalAfterItemDiscount}
        initialType={globalDiscount.type}
        initialValue={globalDiscount.value}
        isAdmin={isAdmin}
        cashierMaxPercent={storeSetting.cashierMaxDiscountPercent}
        cashierMaxAmount={storeSetting.cashierMaxDiscountAmount}
        cashierMaxRemainingAmount={storeSetting.cashierMaxDiscountAmount}
        onApply={handleApplyGlobalDiscount}
      />
    </div>
  );
}
