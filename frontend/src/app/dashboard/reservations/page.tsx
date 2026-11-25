import type { Metadata } from "next";

import { ReservationsPageClient } from "@/features/reservations";

export const metadata: Metadata = {
  title: "Manajemen Reservasi | Pohon Inn",
  description: "Kelola pemesanan kamar dan jadwal tamu hotel Pohon Inn.",
};

export default function ReservationsPage() {
  return <ReservationsPageClient />;
}

