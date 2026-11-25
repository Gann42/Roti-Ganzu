const apiBaseUrl = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1"
).replace(/\/+$/, "");

export const siteConfig = {
  name: "GANZU BAKERY",
  tagline: "Freshly Baked Everyday",
  title: "GANZU BAKERY · Bakery Point of Sale",
  description:
    "Sistem Point of Sale (POS) internal GANZU BAKERY untuk kasir, produk roti & pastry, stok, supplier, transaksi, dan laporan penjualan.",
  apiBaseUrl,
  apiHealthUrl: `${apiBaseUrl}/health`,
} as const;

export const mainNavigation = [
  { label: "Fitur POS", href: "#fitur" },
  { label: "Arsitektur", href: "#arsitektur" },
  { label: "Modul", href: "#modul" },
] as const;
