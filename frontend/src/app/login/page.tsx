import type { Metadata } from "next";
import { BarChart3, Boxes, Croissant, ShoppingBag } from "lucide-react";

import { LoginForm } from "@/features/auth/components/login-form";

export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke sistem Point of Sale GANZU BAKERY (Admin & Kasir).",
};

const operationalPoints = [
  {
    icon: ShoppingBag,
    title: "Kasir cepat",
    description: "Transaksi tunai dan transfer dengan alur yang ringkas.",
  },
  {
    icon: Boxes,
    title: "Stok terkontrol",
    description: "Pantau ketersediaan produk dan peringatan stok minimum.",
  },
  {
    icon: BarChart3,
    title: "Laporan akurat",
    description: "Omzet, HPP, dan laba kotor berbasis data transaksi asli.",
  },
];

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-[#f7f2ea] text-sidebar">
            <Croissant className="size-5" aria-hidden="true" />
          </span>
          <div className="leading-none">
            <p className="font-serif text-lg font-semibold tracking-[0.01em]">
              GANZU BAKERY
            </p>
            <p className="mt-1.5 text-[9px] font-medium uppercase tracking-[0.22em] text-sidebar-muted">
              Bakery Point of Sale
            </p>
          </div>
        </div>

        <div className="max-w-md">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sidebar-muted">
            Premium Artisan Bakery POS
          </p>
          <h2 className="mt-4 font-serif text-[34px] font-semibold leading-[1.2] tracking-tight">
            Setiap transaksi,
            <br />
            serapi adonan pagi.
          </h2>
          <p className="mt-4 max-w-sm text-[13px] leading-6 text-sidebar-foreground/65">
            Satu sistem operasional untuk kasir, stok, produksi, dan laporan
            penjualan GANZU BAKERY.
          </p>

          <div className="mt-9 space-y-4">
            {operationalPoints.map((point) => (
              <div key={point.title} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-white/[0.06] text-[#e9ded0]">
                  <point.icon className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[13px] font-medium text-sidebar-foreground">
                    {point.title}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-5 text-sidebar-muted">
                    {point.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-[11px] text-sidebar-muted">
          © {new Date().getFullYear()} GANZU BAKERY · Freshly Baked Everyday
        </p>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
        <LoginForm />
      </main>
    </div>
  );
}
