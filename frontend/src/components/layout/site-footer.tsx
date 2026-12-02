import { ArrowUpRight } from "lucide-react";

import { Brand } from "@/components/shared/brand";
import { mainNavigation, siteConfig } from "@/config/site";

export function SiteFooter() {
  return (
    <footer className="border-t bg-secondary/40">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-10 md:flex-row md:items-start md:justify-between">
        <div className="space-y-3">
          <Brand />
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            Sistem Point of Sale internal satu toko untuk operasional kasir,
            katalog roti & pastry, stok, supplier, dan laporan penjualan GANZU
            BAKERY.
          </p>
        </div>

        <nav
          aria-label="Navigasi footer"
          className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground"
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
          {siteConfig.apiHealthUrl ? (
            <a
              href={siteConfig.apiHealthUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            >
              API health
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </nav>
      </div>

      <div className="border-t border-border/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} GANZU BAKERY · Freshly Baked Everyday.
          </p>
          <p>Bakery POS · Next.js · Express · Prisma · PostgreSQL</p>
        </div>
      </div>
    </footer>
  );
}
