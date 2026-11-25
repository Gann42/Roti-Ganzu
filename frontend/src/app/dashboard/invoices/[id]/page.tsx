import type { Metadata } from "next";

import { InvoiceDetailClient } from "@/features/invoices";

export const metadata: Metadata = {
  title: "Detail & Cetak Invoice | Pohon Inn",
  description: "Dokumen rincian tagihan, pembayaran, dan cetak invoice resmi Pohon Inn.",
};

export default function InvoiceDetailPage() {
  return <InvoiceDetailClient />;
}

