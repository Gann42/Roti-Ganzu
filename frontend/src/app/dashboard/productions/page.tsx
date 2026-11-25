import type { Metadata } from "next";

import { ProductionsPageClient } from "@/features/productions";

export const metadata: Metadata = {
  title: "Produksi Bakery — GANZU BAKERY POS",
  description:
    "Pencatatan produksi produk jadi, pemakaian bahan baku otomatis berdasarkan resep, dan snapshot HPP GANZU BAKERY.",
};

export default function ProductionsPage() {
  return <ProductionsPageClient />;
}
