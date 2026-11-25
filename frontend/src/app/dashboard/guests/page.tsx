import type { Metadata } from "next";

import { GuestsPageClient } from "@/features/guests";

export const metadata: Metadata = {
  title: "Manajemen Tamu",
  description:
    "Pengelolaan identitas, kontak, dan data tamu Pohon Inn.",
};

export default function GuestsPage() {
  return <GuestsPageClient />;
}
