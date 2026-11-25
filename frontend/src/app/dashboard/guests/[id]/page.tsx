import type { Metadata } from "next";

import { GuestDetailClient } from "@/features/guests";

export const metadata: Metadata = {
  title: "Detail Tamu",
  description:
    "Detail identitas, kontak, dan riwayat reservasi tamu Pohon Inn.",
};

export default function GuestDetailPage() {
  return <GuestDetailClient />;
}
