import type { Metadata } from "next";

import { PaymentsPageClient } from "@/features/payments";

export const metadata: Metadata = {
  title: "Manajemen Pembayaran | Pohon Inn",
  description: "Kelola riwayat transaksi dan pembayaran reservasi Pohon Inn.",
};

export default function PaymentsPage() {
  return <PaymentsPageClient />;
}

