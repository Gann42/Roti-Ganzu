import type { Metadata } from "next";

import { PurchasesPageClient } from "@/features/purchases";

export const metadata: Metadata = {
  title: "Pembelian & Penerimaan — GANZU BAKERY POS",
  description:
    "Manajemen pembelian bahan baku, penerimaan barang, dan pembayaran supplier GANZU BAKERY.",
};

export default function PurchasesPage() {
  return <PurchasesPageClient />;
}
