import type { Metadata } from "next";

import { CategoriesPageClient } from "@/features/categories";

export const metadata: Metadata = {
  title: "Kategori Produk · GANZU BAKERY",
};

export default function CategoriesPage() {
  return <CategoriesPageClient />;
}
