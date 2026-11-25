import type { Metadata } from "next";

import { RoomTypeDetailClient } from "@/features/room-types";

export const metadata: Metadata = {
  title: "Detail Tipe Kamar",
  description:
    "Detail harga, kapasitas, fasilitas, dan kamar yang menggunakan tipe kamar Pohon Inn.",
};

export default function RoomTypeDetailPage() {
  return <RoomTypeDetailClient />;
}
