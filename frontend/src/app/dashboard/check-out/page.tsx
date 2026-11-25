import type { Metadata } from "next";

import { CheckOutPageClient } from "@/features/check-in-out";

export const metadata: Metadata = {
  title: "Check-Out Tamu | Pohon Inn",
  description:
    "Daftar tamu in-house, tagihan akhir, dan proses check-out Pohon Inn.",
};

export default function CheckOutPage() {
  return <CheckOutPageClient />;
}
