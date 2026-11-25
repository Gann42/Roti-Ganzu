import type { Metadata } from "next";

import { ReservationDetailClient } from "@/features/reservations";

export const metadata: Metadata = {
  title: "Detail Reservasi | Pohon Inn",
  description: "Rincian pemesanan kamar, jadwal tamu, dan tagihan hotel Pohon Inn.",
};

export default function ReservationDetailPage() {
  return <ReservationDetailClient />;
}

