import { env } from "../../config/env.js";
import { ApiError } from "../../utils/api-error.js";

export interface MidtransSnapItemInput {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export interface CreateMidtransSnapInput {
  grossAmount: number;
  customerName?: string | null;
  items?: MidtransSnapItemInput[];
  orderId?: string;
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
  grossAmount?: string;
  isPaid: boolean;
  statusMessage?: string;
  raw?: unknown;
}

function getMidtransAuthHeader(): string {
  const serverKey = (env.MIDTRANS_SERVER_KEY || "").trim();
  if (!serverKey || serverKey.includes("ganti-dengan")) {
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

/**
 * Membuat Snap Token Midtrans untuk kasir POS GANZU BAKERY.
 * Hanya mengaktifkan kanal Transfer Bank / Virtual Account (BCA, Mandiri, BNI, BRI, Permata).
 */
export async function createMidtransSnapToken(
  input: CreateMidtransSnapInput,
): Promise<MidtransSnapResult> {
  const roundedGross = Math.round(input.grossAmount);
  if (!Number.isFinite(roundedGross) || roundedGross <= 0) {
    throw new ApiError(400, "Nominal transaksi Midtrans harus lebih dari Rp 0.");
  }

  const orderId =
    input.orderId?.trim() ||
    `GB-POS-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const payload: Record<string, unknown> = {
    transaction_details: {
      order_id: orderId,
      gross_amount: roundedGross,
    },
    customer_details: {
      first_name: input.customerName?.trim() || "Pelanggan POS",
    },
    // Sesuai permintaan: Hanya Transfer Bank / Virtual Account
    enabled_payments: [
      "bca_va",
      "bni_va",
      "bri_va",
      "permata_va",
      "echannel",
      "other_va",
    ],
  };

  if (Array.isArray(input.items) && input.items.length > 0) {
    payload.item_details = input.items.map((it) => ({
      id: it.id.slice(0, 50),
      price: Math.round(it.price),
      quantity: it.quantity,
      name: it.name.slice(0, 50),
    }));
  }

  const response = await fetch(getSnapUrl(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: getMidtransAuthHeader(),
    },
    body: JSON.stringify(payload),
  });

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

  const response = await fetch(`${getApiBaseUrl()}/v2/${encodeURIComponent(cleanId)}/status`, {
    headers: {
      Accept: "application/json",
      Authorization: getMidtransAuthHeader(),
    },
  });

  const body = (await response.json().catch(() => ({}))) as {
    order_id?: string;
    transaction_id?: string;
    transaction_status?: string;
    payment_type?: string;
    gross_amount?: string;
    status_code?: string;
    status_message?: string;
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

  return {
    orderId: cleanId,
    transactionId: body.transaction_id,
    transactionStatus: status,
    paymentType: body.payment_type,
    grossAmount: body.gross_amount,
    isPaid,
    statusMessage: body.status_message,
    raw: body,
  };
}
