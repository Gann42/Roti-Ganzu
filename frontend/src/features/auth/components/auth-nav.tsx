"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, LogIn, LogOut, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAuth } from "@/features/auth";

const roleLabels = {
  ADMIN: "Admin",
  RECEPTIONIST: "Resepsionis",
} as const;

export function AuthNav() {
  const router = useRouter();
  const { user, status, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  if (status === "loading") {
    return (
      <div
        className="h-8 w-20 animate-pulse rounded-md bg-muted"
        aria-hidden="true"
      />
    );
  }

  if (!user) {
    return (
      <Button asChild size="sm">
        <Link href="/login">
          <LogIn aria-hidden="true" />
          Masuk
        </Link>
      </Button>
    );
  }

  async function handleLogout() {
    setLoggingOut(true);

    try {
      await logout();
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <div className="hidden items-center gap-2 sm:flex">
        <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
          <UserRound className="size-4" aria-hidden="true" />
        </span>
        <span className="flex flex-col leading-tight">
          <span className="max-w-36 truncate text-sm font-medium">
            {user.name}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {roleLabels[user.role]}
          </span>
        </span>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleLogout}
        disabled={loggingOut}
      >
        {loggingOut ? (
          <LoaderCircle className="animate-spin" aria-hidden="true" />
        ) : (
          <LogOut aria-hidden="true" />
        )}
        <span className="hidden sm:inline">Keluar</span>
      </Button>
    </div>
  );
}
