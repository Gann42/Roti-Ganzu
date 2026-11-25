import type { Metadata } from "next";

import { ProductsPageClient } from "@/features/products";

export const metadata: Metadata = {
  title: "Manajemen Produk · GANZU BAKERY",
};

export default function ProductsPage() {
  return <ProductsPageClient />;
}
