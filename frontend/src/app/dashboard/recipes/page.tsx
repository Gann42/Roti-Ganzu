import type { Metadata } from "next";

import { RecipesPageClient } from "@/features/recipes";

export const metadata: Metadata = {
  title: "Resep Produk — GANZU BAKERY POS",
  description:
    "Manajemen resep produk jadi, takaran bahan baku, dan estimasi HPP GANZU BAKERY.",
};

export default function RecipesPage() {
  return <RecipesPageClient />;
}
