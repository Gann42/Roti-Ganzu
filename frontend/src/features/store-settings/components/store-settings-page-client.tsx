"use client";

import { Settings } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { SectionCard } from "@/components/shared/section-card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/features/auth";

import { StoreSettingsForm } from "./store-settings-form";

export function StoreSettingsPageClient() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Konfigurasi"
        title="Pengaturan Toko"
        description={
          isAdmin
            ? "Kelola status PPN (Aktif/Nonaktif), persentase tarif PPN, serta identitas toko dan catatan struk GANZU BAKERY."
            : "Lihat status PPN yang berlaku saat ini dan informasi identitas toko GANZU BAKERY."
        }
        badge={
          <Badge variant={isAdmin ? "default" : "muted"}>
            {isAdmin ? "Admin · Dapat Mengubah" : "Kasir · Lihat Saja"}
          </Badge>
        }
      />

      <SectionCard
        title="Pengaturan PPN & Identitas Toko"
        description="Perubahan pengaturan PPN berlaku untuk transaksi POS berikutnya. Transaksi historis tetap menggunakan snapshot pajak saat transaksi dibuat."
        icon={Settings}
      >
        <StoreSettingsForm canEdit={isAdmin} />
      </SectionCard>
    </div>
  );
}
