"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BedDouble,
  Bell,
  CalendarDays,
  CreditCard,
  LayoutDashboard,
  LoaderCircle,
  LogOut,
  Menu,
  Sparkles,
  Tags,
  Trees,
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
  upcoming?: boolean;
}

const navigation: NavigationItem[] = [
  {
    label: "Ringkasan",
    href: "/dashboard",
    icon: LayoutDashboard,
    exact: true,
  },
  { label: "Kamar", href: "/dashboard/rooms", icon: BedDouble },
  { label: "Tipe Kamar", href: "/dashboard/room-types", icon: Tags },
];

const upcomingNavigation: NavigationItem[] = [
  { label: "Reservasi", href: "#", icon: CalendarDays, upcoming: true },
  { label: "Tamu", href: "#", icon: Users, upcoming: true },
  { label: "Pembayaran", href: "#", icon: CreditCard, upcoming: true },
];

const roleLabels = {
  ADMIN: "Admin",
  RECEPTIONIST: "Resepsionis",
} as const;

function pageTitle(pathname: string) {
  if (pathname === "/dashboard") return "Ringkasan";
  if (pathname === "/dashboard/rooms") return "Manajemen Kamar";
  if (pathname === "/dashboard/rooms/create") return "Tambah Kamar";
  if (pathname.startsWith("/dashboard/rooms/")) return "Detail Kamar";
  if (pathname === "/dashboard/room-types") return "Tipe Kamar";
  return "Dashboard";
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

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-md text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-white/60"
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-white/10">
            <Trees className="size-5" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-serif text-lg font-semibold tracking-tight">
              Pohon Inn
            </span>
            <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.18em] text-primary-foreground/60">
              Hotel Management
            </span>
          </span>
        </Link>
      </div>

      <nav
        aria-label="Navigasi dashboard"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-foreground/50">
          Operasional
        </p>
        {navigation.map((item) => {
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
                  ? "bg-white/15 text-primary-foreground shadow-sm"
                  : "text-primary-foreground/75 hover:bg-white/10 hover:text-primary-foreground",
              )}
            >
              <item.icon className="size-4" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}

        <p className="px-3 pt-5 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-foreground/50">
          Segera Hadir
        </p>
        {upcomingNavigation.map((item) => (
          <div
            key={item.label}
            aria-disabled="true"
            className="flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-primary-foreground/40"
          >
            <item.icon className="size-4" aria-hidden="true" />
            <span className="flex-1">{item.label}</span>
            <span className="rounded-full border border-white/15 px-1.5 py-0.5 text-[9px] uppercase tracking-wide">
              Segera
            </span>
          </div>
        ))}
      </nav>

      <div className="m-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
        <div className="flex items-center gap-2 text-xs font-medium text-primary-foreground">
          <Sparkles className="size-3.5" aria-hidden="true" />
          Modul Kamar aktif
        </div>
        <p className="mt-1.5 text-[11px] leading-5 text-primary-foreground/60">
          Kelola kamar, tipe kamar, dan status fisik kamar langsung dari
          dashboard.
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
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-muted/30 px-6">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <Trees className="size-6" aria-hidden="true" />
        </div>
        {status === "loading" ? (
          <>
            <LoaderCircle
              className="size-5 animate-spin text-primary"
              aria-hidden="true"
            />
            <p className="text-sm text-muted-foreground">
              Memeriksa sesi pengguna...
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
    <div className="min-h-screen bg-muted/30">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 bg-primary lg:block">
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
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border/70 bg-background/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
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
              <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
                Pohon Inn
              </p>
              <h1 className="truncate text-sm font-semibold sm:text-base">
                {pageTitle(pathname)}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="hidden text-muted-foreground sm:inline-flex"
              aria-label="Notifikasi"
            >
              <Bell aria-hidden="true" />
            </Button>

            <div className="hidden items-center gap-2.5 border-l border-border pl-3 sm:flex">
              <span className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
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
          {children}
        </main>
      </div>
    </div>
  );
}
