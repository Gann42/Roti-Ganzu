import type { Metadata } from "next";

import { RoomsPageClient } from "@/features/rooms";

export const metadata: Metadata = {
  title: "Manajemen Kamar",
  description:
    "Daftar, pencarian, filter, dan pengelolaan status kamar Pohon Inn.",
};

export default function RoomsPage() {
  return <RoomsPageClient />;
}
