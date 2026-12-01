import type { Metadata } from "next";

import { StoreSettingsPageClient } from "@/features/store-settings";

export const metadata: Metadata = {
  title: "Pengaturan Toko",
};

export default function StoreSettingsPage() {
  return <StoreSettingsPageClient />;
}
