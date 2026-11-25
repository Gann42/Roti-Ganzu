import type { Metadata } from "next";

import { TransactionsPageClient } from "@/features/sales";

export const metadata: Metadata = {
  title: "Riwayat Transaksi · GANZU BAKERY",
};

export default function TransactionsPage() {
  return <TransactionsPageClient />;
}
