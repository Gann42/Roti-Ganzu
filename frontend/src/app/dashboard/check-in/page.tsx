import type { Metadata } from "next";

import { CheckInPageClient } from "@/features/check-in-out";

export const metadata: Metadata = {
  title: "Check-In Tamu | Pohon Inn",
  description:
    "Antrean reservasi terkonfirmasi dan proses check-in tamu Pohon Inn.",
};

export default function CheckInPage() {
  return <CheckInPageClient />;
}
