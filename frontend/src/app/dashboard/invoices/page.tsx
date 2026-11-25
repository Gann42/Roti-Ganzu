import type { Metadata } from "next";

import { InvoicesPageClient } from "@/features/invoices";

export const metadata: Metadata = {
  title: "Daftar Invoice | Pohon Inn",
  description: "Kelola penerbitan, penagihan, dan cetak invoice reservasi Pohon Inn.",
};

export default function InvoicesPage() {
  return <InvoicesPageClient />;
}

