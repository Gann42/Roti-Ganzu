import type { Metadata } from "next";

import { BakeryActivityLogsPageClient } from "@/features/bakery-activity-logs";

export const metadata: Metadata = {
  title: "Log Aktivitas · GANZU BAKERY",
  description:
    "Riwayat log aktivitas operasional dan audit sistem GANZU BAKERY POS.",
};

export default function ActivityLogsPage() {
  return <BakeryActivityLogsPageClient />;
}
