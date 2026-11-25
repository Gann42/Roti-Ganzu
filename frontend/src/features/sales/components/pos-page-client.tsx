"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  Building2,
  CheckCircle2,
  Croissant,
  LoaderCircle,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Store,
  Trash2,
  X,
} from "lucide-react";

import { ProductImage } from "@/components/shared/product-image";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth";
import { listCategories } from "@/features/categories";
import { listProducts } from "@/features/products";
import { StoreSettingsDialog } from "@/features/store-settings";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { CategoryItem } from "@/types/category";
import type { ProductItem } from "@/types/product";
import type { PaymentMethod, SaleRecord } from "@/types/sale";

import {
  checkMidtransStatus,
  createMidtransSnapToken,
  createSale,
} from "../api/sales-api";
import { ReceiptDialog } from "./receipt-dialog";

interface SnapResult {
  transaction_id?: string;
  order_id?: string;
  payment_type?: string;
  status_message?: string;
  va_numbers?: Array<{ bank: string; va_number: string }>;
  permata_va_number?: string;
  bill_key?: string;
  biller_code?: string;
  [key: string]: unknown;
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
  const [discountInput, setDiscountInput] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [paidAmountInput, setPaidAmountInput] = useState("");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [isManualTransfer, setIsManualTransfer] = useState(false);
  const [midtransLoading, setMidtransLoading] = useState(false);
  const [pendingMidtrans, setPendingMidtrans] = useState<{
    orderId: string;
    transactionId?: string;
    paymentType?: string;
    vaNumber?: string;
    bank?: string;
  } | null>(null);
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
    const snapUrl =
      process.env.NEXT_PUBLIC_MIDTRANS_SNAP_URL ||
      "https://app.sandbox.midtrans.com/snap/snap.js";
    const clientKey =
      process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ||
      "Mid-client-RgWN5G0z5G-K1Jyk";

    if (typeof document === "undefined") return;
    if (document.getElementById("midtrans-snap-script")) return;

    const script = document.createElement("script");
    script.id = "midtrans-snap-script";
    script.src = snapUrl;
    script.setAttribute("data-client-key", clientKey);
    script.async = true;
    document.body.appendChild(script);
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
        const [allProducts, allCategories] = await Promise.all([
          fetchAllActiveProducts(),
          fetchAllActiveCategories(),
        ]);

        if (!active) return;
        setProducts(allProducts);
        setCategories(allCategories);
        setLoadError(null);

        // Sinkronkan stok terbaru ke item keranjang bila ada perubahan stok.
        const map = new Map(allProducts.map((p) => [p.id, p]));
        const syncedCart = cartRef.current
          .map((line) => {
            const latest = map.get(line.product.id);
            if (!latest || latest.stock <= 0) return null;
            return {
              product: latest,
              quantity: Math.min(line.quantity, latest.stock),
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

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, line) => sum + line.product.sellingPrice * line.quantity,
        0,
      ),
    [cart],
  );

  const totalItemsCount = useMemo(
    () => cart.reduce((sum, line) => sum + line.quantity, 0),
    [cart],
  );

  const parsedDiscount = useMemo(() => {
    const val = Number(discountInput);
    if (!Number.isFinite(val) || val < 0) return 0;
    return Math.min(val, subtotal);
  }, [discountInput, subtotal]);

  const grandTotal = Math.max(0, subtotal - parsedDiscount);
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
    (nextCart: CartLine[], nextDiscountRaw = discountInput) => {
      if (nextCart.length === 0) {
        setDiscountInput("0");
        setPaidAmountInput("");
        setPaymentConfirmed(false);
        return;
      }

      const nextSub = nextCart.reduce(
        (sum, line) => sum + line.product.sellingPrice * line.quantity,
        0,
      );
      const rawD = Number(nextDiscountRaw);
      const safeD =
        Number.isFinite(rawD) && rawD > 0 ? Math.min(rawD, nextSub) : 0;
      const nextTotal = Math.max(0, nextSub - safeD);

      if (paymentMethod !== "CASH") {
        setPaidAmountInput(nextTotal > 0 ? String(nextTotal) : "");
        setPaymentConfirmed(false);
      }
    },
    [discountInput, paymentMethod],
  );

  function commitCart(nextCart: CartLine[]) {
    cartRef.current = nextCart;
    setCart(nextCart);
    syncPaymentAfterCartChange(nextCart);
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
        i === idx ? { product, quantity: line.quantity + 1 } : line,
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
        line.product.id === productId ? { ...line, quantity: nextQty } : line,
      ),
    );
  }

  function handleRemoveItem(productId: string) {
    commitCart(cartRef.current.filter((line) => line.product.id !== productId));
  }

  function handleClearCart() {
    cartRef.current = [];
    setCart([]);
    setDiscountInput("0");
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
  }) {
    submittingRef.current = true;
    setSubmitting(true);
    setCheckoutError(null);

    try {
      const { sale } = await createSale({
        idempotencyKey,
        items: cart.map((line) => ({
          productId: line.product.id,
          quantity: line.quantity,
        })),
        paymentMethod: params.method,
        paidAmount: params.paidAmount,
        paymentConfirmed: true,
        referenceNumber: params.reference,
        discount: parsedDiscount,
        customerName: customerName.trim() || null,
      });

      setCompletedSale(sale);
      setReceiptOpen(true);

      // Bersihkan keranjang & buat idempotency key baru untuk transaksi berikutnya.
      cartRef.current = [];
      setCart([]);
      setCustomerName("");
      setDiscountInput("0");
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

  async function startMidtransPayment() {
    if (midtransLoading || submitting || cart.length === 0) return;
    if (typeof window === "undefined" || !window.snap) {
      toast({
        variant: "error",
        title: "Midtrans Snap belum siap",
        description:
          "Script Midtrans Snap belum selesai dimuat. Silakan muat ulang halaman atau periksa koneksi internet.",
      });
      return;
    }

    setMidtransLoading(true);
    setCheckoutError(null);

    try {
      const res = await createMidtransSnapToken({
        grossAmount: grandTotal,
        items: cart.map((line) => ({
          id: line.product.id,
          name: line.product.name,
          quantity: line.quantity,
          price: line.product.sellingPrice,
        })),
        customerName: customerName.trim() || undefined,
      });

      setMidtransLoading(false);

      window.snap.pay(res.token, {
        onSuccess: (result: SnapResult) => {
          const refNo =
            result?.transaction_id ||
            result?.order_id ||
            res.orderId;
          void finalizeSale({
            method: "TRANSFER",
            paidAmount: grandTotal,
            reference: refNo,
          });
        },
        onPending: (result: SnapResult) => {
          const vaInfo =
            result?.va_numbers?.[0] ||
            (result?.permata_va_number
              ? { bank: "permata", va_number: result.permata_va_number }
              : null) ||
            (result?.bill_key
              ? {
                  bank: "mandiri",
                  va_number: `${result.biller_code || ""}-${result.bill_key}`,
                }
              : null);

          setPendingMidtrans({
            orderId: res.orderId,
            transactionId: result?.transaction_id,
            paymentType: result?.payment_type,
            vaNumber: vaInfo?.va_number,
            bank: vaInfo?.bank,
          });

          toast({
            variant: "info",
            title: "Menunggu Pembayaran Transfer",
            description: `Order ID ${res.orderId}. Silakan selesaikan pembayaran ke Virtual Account.`,
          });
        },
        onError: (result: SnapResult) => {
          const statusMessage =
            result?.status_message || "Pembayaran gagal diproses oleh Midtrans.";
          setCheckoutError(statusMessage);
          toast({
            variant: "error",
            title: "Pembayaran Midtrans Gagal",
            description: statusMessage,
          });
        },
        onClose: () => {
          toast({
            variant: "info",
            title: "Jendela Pembayaran Ditutup",
            description:
              "Jendela Snap ditutup. Kasir dapat memeriksa status atau mencoba kembali.",
          });
        },
      });
    } catch (err) {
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
    if (!pendingMidtrans || checkingStatus) return;
    setCheckingStatus(true);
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
          paidAmount: grandTotal,
          reference: res.transactionId || pendingMidtrans.orderId,
        });
      } else if (res.transactionStatus === "pending") {
        toast({
          variant: "info",
          title: "Status Masih Pending",
          description:
            "Pelanggan belum menyelesaikan transfer ke Virtual Account.",
        });
      } else {
        toast({
          variant: "error",
          title: `Status: ${res.transactionStatus}`,
          description: `Transaksi Midtrans berstatus ${res.transactionStatus}.`,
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
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            GANZU BAKERY · Point of Sale
          </p>
          <h2 className="mt-0.5 font-serif text-2xl font-bold tracking-tight sm:text-3xl">
            POS Kasir
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStoreSettingsOpen(true)}
            >
              <Store aria-hidden="true" />
              Identitas Toko
            </Button>
          ) : null}
          {completedSale ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReceiptOpen(true)}
            >
              <CheckCircle2 className="text-emerald-600" aria-hidden="true" />
              Struk Terakhir ({completedSale.invoiceNumber})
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
            Segarkan Katalog
          </Button>
        </div>
      </header>

      {loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat katalog POS</AlertTitle>
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      ) : null}

      {/* Main 2-Column POS Layout */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_400px]">
        {/* LEFT: Katalog Produk Grid */}
        <section className="space-y-4">
          {/* Search & Category Pills — ditempatkan tepat di bawah sticky header (h-16 / 64px) agar tidak pernah tertutup */}
          <div className="sticky top-16 z-10 -mx-1 scroll-mt-24 bg-background/95 px-1 pt-2 pb-2 backdrop-blur-xs">
            <div className="space-y-3 rounded-xl border bg-card p-4 shadow-xs">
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
                  className="pl-9 pr-9"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("")}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedCategory === ""
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "border bg-secondary/50 text-foreground hover:bg-secondary"
                  }`}
                >
                  Semua ({products.length})
                </button>
                {categories.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "border bg-secondary/50 text-foreground hover:bg-secondary"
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
                <Skeleton key={idx} className="h-52 rounded-xl" />
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card px-6 py-16 text-center">
              <Croissant
                className="mx-auto size-8 text-muted-foreground/60"
                aria-hidden="true"
              />
              <p className="mt-2.5 text-sm font-semibold">
                Produk tidak ditemukan
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Coba kata kunci lain atau pilih kategori &ldquo;Semua&rdquo;.
              </p>
            </div>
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
                    className={`group relative flex flex-col overflow-hidden rounded-xl border bg-card text-left shadow-xs transition-all ${
                      isOutOfStock
                        ? "cursor-not-allowed opacity-60 grayscale-[35%]"
                        : inCartQty > 0
                          ? "border-primary ring-1 ring-primary/30 hover:shadow-md"
                          : "hover:border-primary/50 hover:shadow-md"
                    }`}
                  >
                    {/* Foto produk masing-masing / placeholder kategori yang rapi */}
                    <div className="relative flex h-28 w-full items-center justify-center overflow-hidden bg-secondary/60">
                      <ProductImage
                        imageUrl={product.imageUrl}
                        name={product.name}
                        categoryName={product.category.name}
                        variant="card"
                        className="transition-transform duration-300 group-hover:scale-105"
                      />

                      {/* Stock Badge */}
                      <span
                        className={`absolute right-2 top-2 rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-xs tabular-nums ${
                          isOutOfStock
                            ? "bg-destructive text-white"
                            : product.isLowStock
                              ? "bg-amber-600 text-white"
                              : "bg-card/90 text-foreground"
                        }`}
                      >
                        {isOutOfStock
                          ? "Habis"
                          : `Stok ${formatNumber(product.stock)}`}
                      </span>

                      {/* In-Cart Count Pill */}
                      {inCartQty > 0 ? (
                        <span className="absolute left-2 top-2 flex size-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground shadow-sm tabular-nums">
                          {inCartQty}
                        </span>
                      ) : null}
                    </div>

                    {/* Product Info */}
                    <div className="flex flex-1 flex-col justify-between p-3">
                      <div>
                        <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                          {product.category.name}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-foreground sm:text-sm">
                          {product.name}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                          {product.sku}
                        </p>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-1 border-t pt-2">
                        <span className="text-sm font-bold text-primary tabular-nums">
                          {formatCurrency(product.sellingPrice)}
                        </span>
                        <span
                          className={`inline-flex size-6 items-center justify-center rounded-md ${
                            isOutOfStock
                              ? "bg-muted text-muted-foreground"
                              : "bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground"
                          }`}
                        >
                          <Plus className="size-3.5" aria-hidden="true" />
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
        <aside className="xl:sticky xl:top-20 xl:self-start">
          <form
            onSubmit={handleCheckout}
            noValidate
            className="flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm"
          >
            {/* Cart Header */}
            <div className="flex items-center justify-between border-b bg-secondary/45 px-4 py-3.5">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <ShoppingCart className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold">Keranjang Belanja</h3>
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
            <div className="max-h-72 space-y-2 overflow-y-auto p-4">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <ShoppingBag
                    className="size-8 text-muted-foreground/45"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-xs font-medium text-muted-foreground">
                    Keranjang masih kosong
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground/80">
                    Klik produk di samping untuk mulai transaksi.
                  </p>
                </div>
              ) : (
                cart.map((line) => (
                  <div
                    key={line.product.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border bg-background/60 p-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {line.product.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {formatCurrency(line.product.sellingPrice)} ×{" "}
                        {line.quantity} ={" "}
                        <strong className="text-foreground">
                          {formatCurrency(
                            line.product.sellingPrice * line.quantity,
                          )}
                        </strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-7"
                        disabled={submitting}
                        onClick={() => handleUpdateQuantity(line.product.id, -1)}
                        aria-label={`Kurangi ${line.product.name}`}
                      >
                        <Minus className="size-3" aria-hidden="true" />
                      </Button>
                      <span className="w-7 text-center text-xs font-semibold tabular-nums">
                        {line.quantity}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-7"
                        disabled={
                          submitting || line.quantity >= line.product.stock
                        }
                        onClick={() => handleUpdateQuantity(line.product.id, 1)}
                        aria-label={`Tambah ${line.product.name}`}
                      >
                        <Plus className="size-3" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-7 text-destructive hover:text-destructive"
                        disabled={submitting}
                        onClick={() => handleRemoveItem(line.product.id)}
                        aria-label={`Hapus ${line.product.name}`}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Ringkasan & Pembayaran */}
            <div className="space-y-3.5 border-t bg-secondary/20 p-4">
              {/* Pelanggan & Diskon */}
              <div className="grid grid-cols-2 gap-2.5">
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
                <div className="space-y-1">
                  <Label
                    htmlFor="pos-discount"
                    className="text-[11px] text-muted-foreground"
                  >
                    Diskon (Rp)
                  </Label>
                  <Input
                    id="pos-discount"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={subtotal}
                    step={1}
                    value={discountInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setDiscountInput(raw);
                      if (paymentMethod !== "CASH") {
                        const d = Number(raw);
                        const safeD =
                          Number.isFinite(d) && d >= 0
                            ? Math.min(d, subtotal)
                            : 0;
                        setPaidAmountInput(
                          String(Math.max(0, subtotal - safeD)),
                        );
                        setPaymentConfirmed(false);
                      }
                      resetIdempotency();
                    }}
                    className="h-8 text-xs"
                    disabled={submitting || cart.length === 0}
                  />
                </div>
              </div>

              {/* Totals */}
              <div className="space-y-1 rounded-xl border bg-card p-3 text-xs tabular-nums">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>{formatCurrency(subtotal)}</span>
                </div>
                {parsedDiscount > 0 ? (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                    <span>Diskon</span>
                    <span>-{formatCurrency(parsedDiscount)}</span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between border-t pt-2 text-base font-bold text-foreground">
                  <span>Total Bayar</span>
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
                        <span>{opt.label}</span>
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
                          ? "bg-destructive/10 text-destructive"
                          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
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
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-primary">
                            Midtrans Virtual Account
                          </span>
                          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                            BCA · Mandiri · BNI · BRI · Permata
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                          Klik tombol di bawah untuk menampilkan popup Midtrans
                          Snap dan mendapatkan nomor Virtual Account tujuan
                          transfer pelanggan.
                        </p>
                      </div>

                      {/* Pending Midtrans State Card */}
                      {pendingMidtrans ? (
                        <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-amber-900 dark:text-amber-200">
                              Menunggu Transfer
                            </span>
                            <span className="font-mono text-[11px] text-amber-800 dark:text-amber-300">
                              {pendingMidtrans.orderId}
                            </span>
                          </div>

                          {pendingMidtrans.vaNumber ? (
                            <div className="rounded-lg bg-background/80 p-2 text-center">
                              <p className="text-[10px] uppercase text-muted-foreground">
                                No. Virtual Account ({pendingMidtrans.bank || "Bank"})
                              </p>
                              <p className="font-mono text-base font-bold tracking-wider text-foreground">
                                {pendingMidtrans.vaNumber}
                              </p>
                            </div>
                          ) : null}

                          <div className="flex gap-2 pt-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8 flex-1 text-xs"
                              disabled={checkingStatus}
                              onClick={() => void handleCheckStatus()}
                            >
                              {checkingStatus ? (
                                <LoaderCircle className="animate-spin" aria-hidden="true" />
                              ) : (
                                <RefreshCw aria-hidden="true" />
                              )}
                              Cek Status
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              className="h-8 flex-1 text-xs"
                              onClick={() => {
                                void finalizeSale({
                                  method: "TRANSFER",
                                  paidAmount: grandTotal,
                                  reference:
                                    pendingMidtrans.transactionId ||
                                    pendingMidtrans.orderId,
                                });
                              }}
                            >
                              Konfirmasi Terima
                            </Button>
                          </div>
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
        />
      ) : null}
    </div>
  );
}
