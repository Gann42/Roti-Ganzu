import type { Metadata } from "next";

import { DashboardShell } from "@/features/dashboard";

export const metadata: Metadata = {
  title: {
    default: "Dashboard",
    template: "%s · GANZU BAKERY POS",
  },
  description:
    "Dashboard kasir, manajemen produk, stok, supplier, transaksi, laporan penjualan, dan pengguna GANZU BAKERY.",
};

export default function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <DashboardShell>{children}</DashboardShell>;
}
