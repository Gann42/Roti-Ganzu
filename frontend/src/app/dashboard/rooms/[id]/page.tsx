import type { Metadata } from "next";

import { RoomDetailClient } from "@/features/rooms";

export const metadata: Metadata = {
  title: "Detail Kamar",
  description:
    "Detail kamar, informasi tipe, status fisik, dan riwayat reservasi.",
};

export default function RoomDetailPage() {
  return <RoomDetailClient />;
}
