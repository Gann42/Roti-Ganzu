"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  ChefHat,
  ClipboardList,
  Croissant,
  Flame,
  History,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  Receipt,
  ShoppingBag,
  Sparkles,
  Tags,
  Truck,
  Users,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth";
import { cn } from "@/lib/utils";

interface NavigationItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
  adminOnly?: boolean;
  upcomingStage?: string;
}

const operationalNavigation: NavigationItem[] = [
  {
    label: "Ringkasan",
    href: "/dashboard",
    icon: LayoutDashboard,
    exact: true,
  },
  {
    label: "POS Kasir",
    href: "/dashboard/pos",
    icon: ShoppingBag,
  },
  {
    label: "Produk",
    href: "/dashboard/products",
    icon: Croissant,
  },
  {
    label: "Kategori",
    href: "/dashboard/categories",
    icon: Tags,
  },
  {
    label: "Stok",
    href: "/dashboard/inventory",
    icon: Boxes,
  },
  {
    label: "Transaksi",
    href: "/dashboard/transactions",
    icon: Receipt,
  },
];

const managementNavigation: NavigationItem[] = [
  {
    label: "Resep Produk",
    href: "/dashboard/recipes",
    icon: ChefHat,
    adminOnly: true,
  },
  {
    label: "Produksi",
    href: "/dashboard/productions",
    icon: Flame,
    adminOnly: true,
  },
  {
    label: "Pembelian",
    href: "/dashboard/purchases",
    icon: ClipboardList,
    adminOnly: true,
  },
  {
    label: "Supplier",
    href: "/dashboard/suppliers",
    icon: Truck,
    adminOnly: true,
  },
  {
    label: "Laporan Penjualan",
    href: "/dashboard/reports",
    icon: BarChart3,
  },
  {
    label: "Manajemen Pengguna",
    href: "/dashboard/users",
    icon: Users,
    adminOnly: true,
  },
  {
    label: "Log Aktivitas",
    href: "/dashboard/activity-logs",
    icon: History,
  },
];

const LEGACY_HOTEL_PATH_PREFIXES = [
  "/dashboard/rooms",
  "/dashboard/room-types",
  "/dashboard/guests",
  "/dashboard/reservations",
  "/dashboard/payments",
  "/dashboard/invoices",
  "/dashboard/check-in",
  "/dashboard/check-out",
] as const;

function isLegacyHotelPath(pathname: string): boolean {
  if (process.env.NEXT_PUBLIC_ENABLE_LEGACY_HOTEL_ROUTES === "true") {
    return false;
  }
  return LEGACY_HOTEL_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

const roleLabels = {
  ADMIN: "Admin",
  CASHIER: "Kasir",
} as const;

function pageTitle(pathname: string) {
  if (pathname === "/dashboard") return "Ringkasan Toko";
  if (pathname === "/dashboard/pos") return "POS Kasir";
  if (pathname === "/dashboard/products") return "Manajemen Produk";
  if (pathname === "/dashboard/categories") return "Kategori Produk";
  if (pathname === "/dashboard/inventory") return "Manajemen Stok";
  if (pathname === "/dashboard/recipes") return "Resep Produk";
  if (pathname === "/dashboard/productions") return "Produksi Bakery";
  if (pathname === "/dashboard/purchases") return "Pembelian & Penerimaan";
  if (pathname === "/dashboard/suppliers") return "Manajemen Supplier";
  if (pathname === "/dashboard/transactions") return "Transaksi & Pembayaran";
  if (pathname === "/dashboard/reports") return "Laporan Penjualan";
  if (pathname === "/dashboard/users") return "Manajemen Pengguna";
  if (pathname === "/dashboard/activity-logs") return "Log Aktivitas Sistem";
  return "Dashboard GANZU BAKERY";
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const visibleManagement = managementNavigation.filter(
    (item) => !item.adminOnly || isAdmin,
  );

  function renderNavItem(item: NavigationItem) {
    if (item.upcomingStage) {
      return (
        <div
          key={item.href}
          aria-disabled="true"
          className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-primary-foreground/45"
        >
          <item.icon className="size-4 shrink-0" aria-hidden="true" />
          <span className="flex-1 truncate">{item.label}</span>
          <span className="rounded-full border border-white/15 px-1.5 py-0.5 text-[9px] uppercase tracking-wide">
            {item.upcomingStage}
          </span>
        </div>
      );
    }

    const active = item.exact
      ? pathname === item.href
      : pathname.startsWith(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
          active
            ? "bg-white/15 text-primary-foreground shadow-xs"
            : "text-primary-foreground/80 hover:bg-white/10 hover:text-primary-foreground",
        )}
      >
        <item.icon className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 border-b border-white/10 px-5">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-md text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-white/15">
            <Croissant className="size-5" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-serif text-base font-bold tracking-tight">
              GANZU BAKERY
            </span>
            <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.18em] text-primary-foreground/70">
              Bakery POS · 1 Toko
            </span>
          </span>
        </Link>
      </div>

      <nav
        aria-label="Navigasi dashboard GANZU BAKERY"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-foreground/55">
          Operasional Toko
        </p>
        {operationalNavigation.map(renderNavItem)}

        {visibleManagement.length > 0 ? (
          <>
            <p className="px-3 pt-5 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-foreground/55">
              Manajemen Admin
            </p>
            {visibleManagement.map(renderNavItem)}
          </>
        ) : null}
      </nav>

      <div className="m-3 rounded-xl border border-white/15 bg-white/10 p-3.5">
        <div className="flex items-center gap-2 text-xs font-medium text-primary-foreground">
          <Sparkles className="size-3.5" aria-hidden="true" />
          {isAdmin ? "Mode Administrator" : "Mode Kasir Aktif"}
        </div>
        <p className="mt-1.5 text-[11px] leading-5 text-primary-foreground/70">
          {isAdmin
            ? "Akses penuh ke pengguna, produk, stok, supplier, dan laporan penjualan GANZU BAKERY."
            : "Akses operasional kasir untuk transaksi penjualan, katalog produk, dan stok toko."}
        </p>
      </div>
    </div>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, status, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace("/login");
    }
  }, [status, router]);

  async function handleLogout() {
    setLoggingOut(true);

    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  if (status !== "authenticated" || !user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-6">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
          <Croissant className="size-6" aria-hidden="true" />
        </div>
        {status === "loading" ? (
          <>
            <LoaderCircle
              className="size-5 animate-spin text-primary"
              aria-hidden="true"
            />
            <p className="text-sm text-muted-foreground">
              Memeriksa sesi GANZU BAKERY...
            </p>
          </>
        ) : (
          <>
            <Skeleton className="h-4 w-48" />
            <p className="text-sm text-muted-foreground">
              Mengalihkan ke halaman masuk...
            </p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 bg-primary shadow-md lg:block">
        <SidebarContent />
      </aside>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-primary shadow-2xl">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute right-3 top-4 z-10 size-8 text-primary-foreground hover:bg-white/10 hover:text-primary-foreground"
              onClick={() => setSidebarOpen(false)}
              aria-label="Tutup menu"
            >
              <X aria-hidden="true" />
            </Button>
            <SidebarContent onNavigate={() => setSidebarOpen(false)} />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-72">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 shadow-2xs sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka menu navigasi"
            >
              <Menu aria-hidden="true" />
            </Button>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">
                GANZU BAKERY
              </p>
              <h1 className="truncate text-sm font-semibold sm:text-base">
                {pageTitle(pathname)}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-2.5 sm:flex">
              <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-primary">
                {initials(user.name)}
              </span>
              <div className="leading-tight">
                <p className="max-w-40 truncate text-sm font-medium">
                  {user.name}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {roleLabels[user.role]}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={loggingOut}
              aria-label="Keluar dari akun"
            >
              {loggingOut ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <LogOut aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Keluar</span>
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {isLegacyHotelPath(pathname) ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border bg-card px-6 py-16 text-center shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                404 · GANZU BAKERY
              </p>
              <h2 className="font-serif text-xl font-semibold text-foreground">
                Halaman Tidak Tersedia
              </h2>
              <p className="max-w-md text-xs leading-5 text-muted-foreground">
                Rute ini tidak termasuk dalam modul aktif GANZU BAKERY POS.
              </p>
              <Button asChild variant="outline" size="sm" className="mt-1">
                <Link href="/dashboard">Kembali ke Dashboard</Link>
              </Button>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
