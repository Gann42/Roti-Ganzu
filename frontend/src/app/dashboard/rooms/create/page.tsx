import type { Metadata } from "next";

import { CreateRoomClient } from "@/features/rooms";

export const metadata: Metadata = {
  title: "Tambah Kamar",
  description: "Formulir penambahan kamar baru Pohon Inn.",
};

export default function CreateRoomPage() {
  return <CreateRoomClient />;
}
