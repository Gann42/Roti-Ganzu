import type { Metadata } from "next";

import { InventoryPageClient } from "@/features/inventory";

export const metadata: Metadata = {
  title: "Manajemen Stok · GANZU BAKERY",
};

export default function InventoryPage() {
  return <InventoryPageClient />;
}
