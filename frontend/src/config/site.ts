const configuredApiUrl = (process.env.NEXT_PUBLIC_API_URL ?? "")
  .trim()
  .replace(/\/+$/, "");

// Pada mode production (Vercel Services same-origin), gunakan /api/v1 bila NEXT_PUBLIC_API_URL tidak disetel eksplisit.
const apiBaseUrl =
  configuredApiUrl ||
  (process.env.NODE_ENV === "production" ? "/api/v1" : "http://localhost:4000/api/v1");

export const siteConfig = {
  name: "GANZU BAKERY",
  tagline: "Freshly Baked Everyday",
  title: "GANZU BAKERY · Bakery Point of Sale",
  description:
    "Sistem Point of Sale (POS) internal GANZU BAKERY untuk kasir, produk roti & pastry, stok, supplier, transaksi, dan laporan penjualan.",
  apiBaseUrl,
  apiHealthUrl: apiBaseUrl ? `${apiBaseUrl}/health` : "",
} as const;

export const mainNavigation = [
  { label: "Fitur POS", href: "#fitur" },
  { label: "Arsitektur", href: "#arsitektur" },
  { label: "Modul", href: "#modul" },
] as const;
