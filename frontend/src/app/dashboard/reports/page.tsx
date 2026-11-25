import type { Metadata } from "next";

import { BakeryReportsPageClient } from "@/features/bakery-reports";

export const metadata: Metadata = {
  title: "Laporan Penjualan · GANZU BAKERY",
  description:
    "Laporan penjualan harian, mingguan, bulanan, perhitungan laba kotor, dan ekspor CSV GANZU BAKERY.",
};

export default function ReportsPage() {
  return <BakeryReportsPageClient />;
}
