import type { Metadata } from "next";

import { DashboardShell } from "@/features/dashboard";

export const metadata: Metadata = {
  title: {
    default: "Dashboard",
    template: "%s · Dashboard Pohon Inn",
  },
  description:
    "Dashboard manajemen kamar dan tipe kamar Pohon Inn Hotel Management System.",
};

export default function DashboardLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <DashboardShell>{children}</DashboardShell>;
}
