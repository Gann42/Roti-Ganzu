import type { Metadata } from "next";

import { UsersPageClient } from "@/features/users";

export const metadata: Metadata = {
  title: "Manajemen Pengguna",
  description:
    "Kelola akun Admin dan Kasir GANZU BAKERY beserta peran dan status aktif.",
};

export default function UsersPage() {
  return <UsersPageClient />;
}
