import type { Metadata } from "next";

import { PosPageClient } from "@/features/sales";

export const metadata: Metadata = {
  title: "POS Kasir · GANZU BAKERY",
};

export default function PosPage() {
  return <PosPageClient />;
}
