import crypto from "node:crypto";

import { env } from "../../config/env.js";
import {
  getBakeryPrisma,
  isBakeryDatabaseConfigured,
} from "../../lib/bakery-prisma.js";
import { ApiError } from "../../utils/api-error.js";

export interface MidtransSnapItemInput {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export interface CreateMidtransSnapInput {
  grossAmount: number;
  discount?: number;
  customerName?: string | null;
  items?: MidtransSnapItemInput[];
  orderId?: string;
}

export interface MidtransClientConfig {
  enabled: boolean;
  isProduction: boolean;
  clientKey: string;
  snapUrl: string;
}

export interface MidtransSnapResult {
  token: string;
  redirectUrl: string;
  orderId: string;
}

export interface MidtransStatusResult {
  orderId: string;
  transactionId?: string;
  transactionStatus: string;
  paymentType?: string;
  bank?: string;
  vaNumber?: string;
  grossAmount?: string;
  isPaid: boolean;
  statusMessage?: string;
  raw?: unknown;
}

interface MidtransItemDetailPayload {
  id: string;
  price: number;
  quantity: number;
  name: string;
}

function isConfiguredKey(value: string | undefined, expectedPrefix?: string): boolean {
  const trimmed = (value || "").trim();
  if (!trimmed || trimmed.includes("ganti-dengan")) {
    return false;
  }
  if (expectedPrefix && trimmed.length < 10) {
    return false;
  }
  return true;
}

export function getMidtransClientConfig(): MidtransClientConfig {
  const serverReady = isConfiguredKey(env.MIDTRANS_SERVER_KEY, "Mid-server");
  const clientKey = (env.MIDTRANS_CLIENT_KEY || "").trim();
  const clientReady = isConfiguredKey(clientKey, "Mid-client");
  const snapUrl = env.midtransIsProduction
    ? "https://app.midtrans.com/snap/snap.js"
    : "https://app.sandbox.midtrans.com/snap/snap.js";

  return {
    enabled: serverReady && clientReady,
    isProduction: env.midtransIsProduction,
    clientKey: clientReady ? clientKey : "",
    snapUrl,
  };
}

function getMidtransAuthHeader(): string {
  const serverKey = (env.MIDTRANS_SERVER_KEY || "").trim();
  if (!isConfiguredKey(serverKey)) {
    throw new ApiError(
      503,
      "MIDTRANS_SERVER_KEY belum dikonfigurasikan di backend/.env. Silakan lengkapi kunci akses Midtrans Anda.",
    );
  }
  return `Basic ${Buffer.from(`${serverKey}:`).toString("base64")}`;
}

function getSnapUrl(): string {
  return env.midtransIsProduction
    ? "https://app.midtrans.com/snap/v1/transactions"
    : "https://app.sandbox.midtrans.com/snap/v1/transactions";
}

function getApiBaseUrl(): string {
  return env.midtransIsProduction
    ? "https://api.midtrans.com"
    : "https://api.sandbox.midtrans.com";
}

function sanitizeMidtransLabel(value: string, fallback: string, maxLen = 50): string {
  const cleaned = value.replace(/[\r\n\t]+/g, " ").trim();
  return (cleaned || fallback).slice(0, maxLen);
}

/**
 * Menyusun item_details Midtrans yang selalu konsisten:
 * sum(price * quantity) === grossAmount (termasuk potongan diskon atau pembulatan).
 *
 * Semua harga dibulatkan ke integer (Midtrans tidak menerima desimal).
 * Selisih akhir direkonsiliasi via item ADJUSTMENT agar tidak gagal validasi Midtrans.
 */
function buildMidtransItemDetails(
  items: MidtransSnapItemInput[],
  roundedGross: number,
  roundedDiscount: number,
): MidtransItemDetailPayload[] {
  const details: MidtransItemDetailPayload[] = items.map((it) => {
    const unitPrice = Math.round(Number(it.price));
    const qty = Math.round(Number(it.quantity));
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isFinite(qty) || qty <= 0) {
      throw new ApiError(400, `Data item Midtrans tidak valid untuk "${it.name}".`);
    }
    return {
      id: sanitizeMidtransLabel(it.id, "ITEM", 50),
      price: unitPrice,
      quantity: qty,
      name: sanitizeMidtransLabel(it.name, "Produk", 50),
    };
  });

  if (roundedDiscount > 0) {
    details.push({
      id: "DISCOUNT",
      price: -roundedDiscount,
      quantity: 1,
      name: "Diskon Transaksi",
    });
  }

  // Rekonsiliasi selisih agar sum(item_details) selalu === gross_amount.
  // Harus dihitung SETELAH semua item (termasuk diskon) ditambahkan.
  const currentSum = details.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
  const diff = roundedGross - currentSum;

  if (diff !== 0) {
    // Jika item DISCOUNT sudah ada (roundedDiscount > 0), tambah ADJUSTMENT terpisah.
    // Jika belum ada diskon dan diff negatif, pakai label DISCOUNT.
    if (diff < 0 && roundedDiscount === 0) {
      details.push({
        id: "DISCOUNT",
        price: diff,
        quantity: 1,
        name: "Diskon Transaksi",
      });
    } else {
      details.push({
        id: "ADJUSTMENT",
        price: diff,
        quantity: 1,
        name: diff > 0 ? "Biaya / Penyesuaian" : "Potongan Penyesuaian",
      });
    }
  }

  return details;
}

/**
 * Memvalidasi stok & harga produk yang terdaftar di database agar kasir tidak
 * membuka tagihan Midtrans untuk barang habis atau harga yang sudah berubah.
 */
async function validateCatalogItemsIfPresent(items: MidtransSnapItemInput[]) {
  if (!isBakeryDatabaseConfigured() || items.length === 0) return;

  const mergedQty = new Map<string, { qty: number; price: number }>();
  for (const it of items) {
    const prev = mergedQty.get(it.id);
    mergedQty.set(it.id, {
      qty: (prev?.qty ?? 0) + Math.round(it.quantity),
      price: Math.round(it.price),
    });
  }

  const db = getBakeryPrisma();
  const dbProducts = await db.product.findMany({
    where: { id: { in: Array.from(mergedQty.keys()) } },
    select: {
      id: true,
      name: true,
      productType: true,
      unit: true,
      sellingPrice: true,
      stock: true,
      isActive: true,
    },
  });

  for (const product of dbProducts) {
    if (product.productType === "RAW_MATERIAL") {
      throw ApiError.badRequest(
        `Bahan baku "${product.name}" tidak dapat dijual melalui POS Kasir.`,
      );
    }
    if (!product.isActive) {
      throw ApiError.badRequest(
        `Produk "${product.name}" sedang nonaktif dan tidak dapat dijual.`,
      );
    }
    const requested = mergedQty.get(product.id);
    if (!requested) continue;

    if (product.stock < requested.qty) {
      throw ApiError.badRequest(
        `Stok "${product.name}" tidak mencukupi (tersedia ${product.stock} ${product.unit}, diminta ${requested.qty} ${product.unit}).`,
      );
    }

    const dbPrice = Math.round(Number(product.sellingPrice));
    if (dbPrice !== requested.price) {
      throw ApiError.badRequest(
        `Harga produk "${product.name}" telah diperbarui di master produk. Silakan segarkan katalog sebelum memproses pembayaran.`,
      );
    }
  }
}

/**
 * Membuat Snap Token Midtrans untuk kasir POS GANZU BAKERY.
 * `enabled_payments` dipasang eksplisit agar Virtual Account bank lengkap
 * dan QRIS selalu tampil di popup Snap, terlepas dari konfigurasi default dashboard.
 */

/** Daftar metode pembayaran yang ditampilkan di popup Midtrans Snap. */
const SNAP_ENABLED_PAYMENTS = [
  // Virtual Account bank
  "bca_va",
  "bni_va",
  "bri_va",
  "mandiri_bill",
  "permata_va",
  "other_va",
  // QRIS (mencakup GoPay, ShopeePay, Dana, OVO, dll via QRIS)
  "gopay",
  "qris",
];

export async function createMidtransSnapToken(
  input: CreateMidtransSnapInput,
): Promise<MidtransSnapResult> {
  const roundedGross = Math.round(input.grossAmount);
  if (!Number.isFinite(roundedGross) || roundedGross <= 0) {
    throw new ApiError(400, "Nominal transaksi Midtrans harus lebih dari Rp 0.");
  }

  const roundedDiscount = Math.round(input.discount ?? 0);
  if (!Number.isFinite(roundedDiscount) || roundedDiscount < 0) {
    throw new ApiError(400, "Nominal diskon Midtrans tidak valid.");
  }

  if (Array.isArray(input.items) && input.items.length > 0) {
    await validateCatalogItemsIfPresent(input.items);
  }

  const randHex = crypto.randomBytes(3).toString("hex").toUpperCase();
  const orderId = input.orderId?.trim() || `GB-POS-${Date.now()}-${randHex}`;

  const payload: Record<string, unknown> = {
    transaction_details: {
      order_id: orderId,
      gross_amount: roundedGross,
    },
    customer_details: {
      first_name: sanitizeMidtransLabel(
        input.customerName || "Pelanggan POS",
        "Pelanggan POS",
        100,
      ),
    },
    enabled_payments: SNAP_ENABLED_PAYMENTS,
  };

  if (Array.isArray(input.items) && input.items.length > 0) {
    payload.item_details = buildMidtransItemDetails(
      input.items,
      roundedGross,
      roundedDiscount,
    );
  }

  let response: Response;
  try {
    response = await fetch(getSnapUrl(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: getMidtransAuthHeader(),
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    throw new ApiError(
      502,
      `Gagal menghubungi server Midtrans: ${err instanceof Error ? err.message : "kesalahan jaringan"}`,
    );
  }

  const body = (await response.json().catch(() => ({}))) as {
    token?: string;
    redirect_url?: string;
    error_messages?: string[];
    message?: string;
  };

  if (!response.ok || !body.token) {
    const errorDetails =
      body.error_messages?.join(", ") ||
      body.message ||
      `HTTP status ${response.status}`;
    throw new ApiError(
      502,
      `Midtrans Snap gagal membuat transaksi: ${errorDetails}`,
    );
  }

  return {
    token: body.token,
    redirectUrl: body.redirect_url || "",
    orderId,
  };
}

function extractVaDetails(body: {
  va_numbers?: Array<{ bank?: string; va_number?: string }>;
  permata_va_number?: string;
  bill_key?: string;
  biller_code?: string;
}): { bank?: string; vaNumber?: string } {
  const firstVa = body.va_numbers?.[0];
  if (firstVa?.va_number) {
    return { bank: firstVa.bank, vaNumber: firstVa.va_number };
  }
  if (body.permata_va_number) {
    return { bank: "permata", vaNumber: body.permata_va_number };
  }
  if (body.bill_key) {
    return {
      bank: "mandiri",
      vaNumber: body.biller_code
        ? `${body.biller_code}-${body.bill_key}`
        : body.bill_key,
    };
  }
  return {};
}

/**
 * Memeriksa status transaksi pembayaran Midtrans berdasarkan Order ID.
 */
export async function getMidtransTransactionStatus(
  orderId: string,
): Promise<MidtransStatusResult> {
  const cleanId = orderId.trim();
  if (!cleanId) {
    throw new ApiError(400, "Order ID Midtrans wajib diisi.");
  }

  let response: Response;
  try {
    response = await fetch(
      `${getApiBaseUrl()}/v2/${encodeURIComponent(cleanId)}/status`,
      {
        headers: {
          Accept: "application/json",
          Authorization: getMidtransAuthHeader(),
        },
      },
    );
  } catch (err) {
    throw new ApiError(
      502,
      `Gagal menghubungi API status Midtrans: ${err instanceof Error ? err.message : "kesalahan jaringan"}`,
    );
  }

  const body = (await response.json().catch(() => ({}))) as {
    order_id?: string;
    transaction_id?: string;
    transaction_status?: string;
    payment_type?: string;
    gross_amount?: string;
    status_code?: string;
    status_message?: string;
    va_numbers?: Array<{ bank?: string; va_number?: string }>;
    permata_va_number?: string;
    bill_key?: string;
    biller_code?: string;
  };

  if (response.status === 404 || body.status_code === "404") {
    return {
      orderId: cleanId,
      transactionStatus: "not_found",
      isPaid: false,
      statusMessage: "Transaksi belum tercatat di Midtrans.",
      raw: body,
    };
  }

  if (!response.ok) {
    throw new ApiError(
      502,
      `Gagal memeriksa status Midtrans: ${body.status_message || `HTTP ${response.status}`}`,
    );
  }

  const status = (body.transaction_status || "").toLowerCase();
  const isPaid = status === "settlement" || status === "capture";
  const vaDetails = extractVaDetails(body);

  return {
    orderId: cleanId,
    transactionId: body.transaction_id,
    transactionStatus: status,
    paymentType: body.payment_type,
    bank: vaDetails.bank,
    vaNumber: vaDetails.vaNumber,
    grossAmount: body.gross_amount,
    isPaid,
    statusMessage: body.status_message,
    raw: body,
  };
}
