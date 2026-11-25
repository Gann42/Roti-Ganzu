import type { Metadata } from "next";

import { SuppliersPageClient } from "@/features/suppliers";

export const metadata: Metadata = {
  title: "Manajemen Supplier · GANZU BAKERY",
};

export default function SuppliersPage() {
  return <SuppliersPageClient />;
}
