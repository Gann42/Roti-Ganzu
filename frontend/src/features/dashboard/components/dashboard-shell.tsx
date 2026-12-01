"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  ChefHat,
  ChevronRight,
  ClipboardList,
  Croissant,
  Flame,
  History,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  Receipt,
  Settings,
  ShoppingBag,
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
    label: "Manajemen Pengguna",
    href: "/dashboard/users",
    icon: Users,
    adminOnly: true,
  },
  {
    label: "Pengaturan Toko",
    href: "/dashboard/settings",
    icon: Settings,
  },
];

const analysisNavigation: NavigationItem[] = [
  {
    label: "Laporan Penjualan",
    href: "/dashboard/reports",
    icon: BarChart3,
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
  ADMIN: "Administrator",
  CASHIER: "Kasir",
} as const;

const pageMeta: Record<string, { title: string; group: string }> = {
  "/dashboard": { title: "Ringkasan Toko", group: "Operasional" },
  "/dashboard/pos": { title: "POS Kasir", group: "Operasional" },
  "/dashboard/products": { title: "Produk", group: "Operasional" },
  "/dashboard/categories": { title: "Kategori", group: "Operasional" },
  "/dashboard/inventory": { title: "Stok", group: "Operasional" },
  "/dashboard/transactions": { title: "Transaksi", group: "Operasional" },
  "/dashboard/recipes": { title: "Resep Produk", group: "Manajemen" },
  "/dashboard/productions": { title: "Produksi", group: "Manajemen" },
  "/dashboard/purchases": { title: "Pembelian", group: "Manajemen" },
  "/dashboard/suppliers": { title: "Supplier", group: "Manajemen" },
  "/dashboard/users": { title: "Manajemen Pengguna", group: "Manajemen" },
  "/dashboard/settings": { title: "Pengaturan Toko", group: "Manajemen" },
  "/dashboard/reports": { title: "Laporan Penjualan", group: "Analisis" },
  "/dashboard/activity-logs": { title: "Log Aktivitas", group: "Analisis" },
};

function getPageMeta(pathname: string) {
  return (
    pageMeta[pathname] ?? {
      title: "Dashboard GANZU BAKERY",
      group: "Operasional",
    }
  );
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function NavSection({
  label,
  items,
  pathname,
  onNavigate,
}: {
  label: string;
  items: NavigationItem[];
  pathname: string;
  onNavigate?: () => void;
}) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-0.5">
      <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-white/40">
        {label}
      </p>
      {items.map((item) => {
        if (item.upcomingStage) {
          return (
            <div
              key={item.href}
              aria-disabled="true"
              className="flex cursor-not-allowed items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium text-sidebar-foreground/35"
            >
              <item.icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="flex-1 truncate">{item.label}</span>
              <span className="rounded border border-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wide">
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
              "group relative flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors duration-150",
              active
                ? "bg-white/[0.08] text-sidebar-foreground"
                : "text-sidebar-foreground/65 hover:bg-white/[0.05] hover:text-sidebar-foreground",
            )}
          >
            {active ? (
              <span
                className="absolute inset-y-1.5 left-0 w-[2px] rounded-full bg-[#e9ded0]"
                aria-hidden="true"
              />
            ) : null}
            <item.icon
              className={cn(
                "size-4 shrink-0 transition-colors",
                active
                  ? "text-[#e9ded0]"
                  : "text-sidebar-muted group-hover:text-sidebar-foreground/80",
              )}
              aria-hidden="true"
            />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
}

function SidebarContent({
  onNavigate,
  onClose,
}: {
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const visibleManagement = managementNavigation.filter(
    (item) => !item.adminOnly || isAdmin,
  );

  return (
    <div className="flex h-full flex-col bg-sidebar">
      <div className="flex h-[72px] shrink-0 items-center gap-2.5 border-b border-sidebar-border px-4">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex min-w-0 items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-white/50"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#f7f2ea] text-sidebar">
            <Croissant className="size-[18px]" aria-hidden="true" />
          </span>
          <span className="min-w-0 leading-none">
            <span className="block truncate font-serif text-[15px] font-semibold tracking-[0.01em] text-sidebar-foreground">
              GANZU BAKERY
            </span>
            <span className="mt-1 block text-[9px] font-medium uppercase tracking-[0.2em] text-sidebar-muted">
              Bakery POS
            </span>
          </span>
        </Link>
        {onClose ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="ml-auto shrink-0 text-sidebar-foreground/70 hover:bg-white/10 hover:text-sidebar-foreground"
            onClick={onClose}
            aria-label="Tutup menu"
          >
            <X aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      <nav
        aria-label="Navigasi dashboard GANZU BAKERY"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-5"
      >
        <NavSection
          label="Operasional"
          items={operationalNavigation}
          pathname={pathname}
          onNavigate={onNavigate}
        />
        <NavSection
          label="Manajemen"
          items={visibleManagement}
          pathname={pathname}
          onNavigate={onNavigate}
        />
        <NavSection
          label="Analisis"
          items={analysisNavigation}
          pathname={pathname}
          onNavigate={onNavigate}
        />
      </nav>

      <div className="shrink-0 border-t border-sidebar-border p-3">
        <div className="flex items-center gap-2.5 rounded-lg bg-white/[0.04] px-2.5 py-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f7f2ea]/10 text-[11px] font-semibold text-sidebar-foreground ring-1 ring-white/10">
            {user ? initials(user.name) : "GB"}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-xs font-medium text-sidebar-foreground">
              {user?.name ?? "Pengguna"}
            </p>
            <p className="mt-0.5 text-[10px] text-sidebar-muted">
              {user ? roleLabels[user.role] : "—"}
            </p>
          </div>
          <span
            className="size-1.5 shrink-0 rounded-full bg-success"
            title="Sesi aktif"
            aria-label="Sesi aktif"
          />
        </div>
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

  useEffect(() => {
    if (!sidebarOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [sidebarOpen]);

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
        <div className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-[var(--shadow-card)]">
          <Croissant className="size-5" aria-hidden="true" />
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

  const meta = getPageMeta(pathname);

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[250px] lg:block">
        <SidebarContent />
      </aside>

      {sidebarOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-[#1c130d]/55 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="absolute inset-y-0 left-0 w-[272px] max-w-[86vw] animate-[drawer-in_180ms_ease-out] shadow-2xl">
            <SidebarContent
              onNavigate={() => setSidebarOpen(false)}
              onClose={() => setSidebarOpen(false)}
            />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[250px]">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between gap-3 border-b border-border bg-card/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="shrink-0 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka menu navigasi"
            >
              <Menu aria-hidden="true" />
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                <span>Dashboard</span>
                <ChevronRight className="size-3 opacity-60" aria-hidden="true" />
                <span className="truncate text-primary/80">{meta.group}</span>
              </div>
              <p className="mt-0.5 truncate text-sm font-semibold tracking-tight text-foreground">
                {meta.title}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-1.5 rounded-full border border-success/20 bg-success/[0.07] px-2.5 py-1 text-[10px] font-medium text-success lg:flex">
              <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
              Toko Aktif
            </div>

            <div className="hidden items-center gap-2.5 sm:flex">
              <div className="text-right leading-tight">
                <p className="max-w-36 truncate text-xs font-medium text-foreground">
                  {user.name}
                </p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  {roleLabels[user.role]}
                </p>
              </div>
              <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-primary ring-1 ring-border">
                {initials(user.name)}
              </span>
            </div>

            <div className="hidden h-6 w-px bg-border sm:block" aria-hidden="true" />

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

        <main className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {isLegacyHotelPath(pathname) ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card px-6 py-16 text-center shadow-[var(--shadow-card)]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                404 · GANZU BAKERY
              </p>
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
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
