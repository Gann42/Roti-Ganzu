import type { Metadata } from "next";

import { BakeryDashboardOverview } from "@/features/dashboard";

export const metadata: Metadata = {
  title: "Ringkasan Toko · GANZU BAKERY",
};

export default function DashboardPage() {
  return <BakeryDashboardOverview />;
}
