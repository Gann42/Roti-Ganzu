import { Activity } from "lucide-react";

import { Brand } from "@/components/shared/brand";
import { Button } from "@/components/ui/button";
import { mainNavigation, siteConfig } from "@/config/site";
import { AuthNav } from "@/features/auth/components/auth-nav";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-6">
        <Brand />

        <nav
          aria-label="Navigasi utama"
          className="hidden items-center gap-6 text-sm text-muted-foreground md:flex"
        >
          {mainNavigation.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="transition-colors hover:text-foreground"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          {siteConfig.apiHealthUrl ? (
            <Button asChild variant="outline" size="sm">
              <a
                href={siteConfig.apiHealthUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Buka status API di tab baru"
              >
                <Activity aria-hidden="true" />
                <span className="hidden sm:inline">Status API</span>
                <span className="sm:hidden">API</span>
              </a>
            </Button>
          ) : null}
          <AuthNav />
        </div>
      </div>
    </header>
  );
}
