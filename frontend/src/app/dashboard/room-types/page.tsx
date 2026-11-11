import type { Metadata } from "next";

import { RoomTypesPageClient } from "@/features/room-types";

export const metadata: Metadata = {
  title: "Tipe Kamar",
  description:
    "Pengelolaan harga, kapasitas, luas, dan fasilitas tipe kamar Pohon Inn.",
};

export default function RoomTypesPage() {
  return <RoomTypesPageClient />;
}
