import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  Check,
  Croissant,
  CreditCard,
  Database,
  LayoutTemplate,
  Receipt,
  ServerCog,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tags,
  Truck,
  Users,
} from "lucide-react";

import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface FeatureItem {
  icon: LucideIcon;
  title: string;
  description: string;
}

const coreModules: FeatureItem[] = [
  {
    icon: ShoppingBag,
    title: "POS Kasir Cepat",
    description:
      "Katalog roti & pastry responsif, keranjang belanja, diskon, dan kalkulasi kembalian otomatis.",
  },
  {
    icon: Croissant,
    title: "Manajemen Produk & Kategori",
    description:
      "Kelola SKU, harga jual, harga modal, kategori produk, dan status aktif dalam satu tempat.",
  },
  {
    icon: Boxes,
    title: "Manajemen Stok Otomatis",
    description:
      "Stok berkurang otomatis setelah pembayaran berhasil, lengkap dengan alert stok menipis.",
  },
  {
    icon: Truck,
    title: "Data Supplier",
    description:
      "Catat pemasok bahan baku & produk bakery beserta riwayat stok masuk dari supplier.",
  },
  {
    icon: Receipt,
    title: "Transaksi & Pembayaran",
    description:
      "Mendukung pembayaran Tunai, Transfer, QRIS, Debit, anti-transaksi ganda, dan struk GANZU BAKERY.",
  },
  {
    icon: BarChart3,
    title: "Laporan Penjualan & CSV",
    description:
      "Pantau omset harian, produk terlaris, performa metode bayar, dan ekspor CSV siap Excel.",
  },
  {
    icon: Users,
    title: "Manajemen Pengguna & RBAC",
    description:
      "Kelola akun Admin dan Kasir dengan pembatasan hak akses ketat di level API dan antarmuka.",
  },
  {
    icon: ShieldCheck,
    title: "Audit Log Aktivitas",
    description:
      "Seluruh transaksi, mutasi stok, perubahan harga, dan pengelolaan akun tercatat rapi.",
  },
];

const stackCards = [
  {
    icon: LayoutTemplate,
    label: "Frontend",
    title: "Next.js App Router",
    items: [
      "Next.js 16 + TypeScript Strict",
      "Tailwind CSS & Shadcn UI",
      "Tema Cream, Putih & Cokelat",
      "Responsif Desktop & Tablet",
    ],
  },
  {
    icon: ServerCog,
    label: "Backend",
    title: "Express REST API",
    items: [
      "Node.js + Express 5 + Zod",
      "JWT HttpOnly Cookie + bcrypt",
      "RBAC Admin & Kasir",
      "Proteksi Anti-Transaksi Ganda",
    ],
  },
  {
    icon: Database,
    label: "Database",
    title: "PostgreSQL + Prisma",
    items: [
      "Database Terpisah Khusus Bakery",
      "Prisma ORM 7 + Adapter PG",
      "Transaksi Atomik Stok & POS",
      "Audit Trail & Integrity Checks",
    ],
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b bg-gradient-to-b from-secondary/60 via-background to-background">
          <div className="mx-auto max-w-6xl px-6 py-16 sm:py-24">
            <div className="max-w-3xl space-y-6">
              <Badge
                variant="outline"
                className="gap-1.5 border-primary/25 bg-card px-3 py-1 text-xs font-medium text-primary shadow-xs"
              >
                <Sparkles className="size-3.5" aria-hidden="true" />
                Single-Store Bakery Point of Sale
              </Badge>

              <h1 className="font-serif text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
                GANZU BAKERY{" "}
                <span className="text-primary">Point of Sale</span>
              </h1>

              <p className="max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
                Sistem kasir dan operasional internal satu toko untuk{" "}
                <strong className="font-semibold text-foreground">
                  GANZU BAKERY
                </strong>
                . Kelola penjualan kasir, produk roti & pastry, stok harian,
                supplier, pengguna Admin & Kasir, hingga laporan penjualan dalam
                satu antarmuka yang hangat, bersih, dan cepat.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button asChild size="lg" className="gap-2 shadow-sm">
                  <Link href="/login">
                    Masuk ke Kasir & Dashboard
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <a href="#modul">Lihat Modul POS</a>
                </Button>
              </div>
            </div>

            <div className="mt-12 grid gap-4 sm:grid-cols-3">
              <div className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-xs">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <CreditCard className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Kasir Cepat & Aman</p>
                  <p className="text-xs text-muted-foreground">
                    Anti transaksi ganda & potong stok otomatis
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-xs">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Tags className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Satu Toko Terpadu</p>
                  <p className="text-xs text-muted-foreground">
                    Produk, stok, supplier & laporan terpusat
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border bg-card p-4 shadow-xs">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <ShieldCheck className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Role Admin & Kasir</p>
                  <p className="text-xs text-muted-foreground">
                    Hak akses terkontrol dengan audit log
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Modul POS */}
        <section id="modul" className="mx-auto max-w-6xl px-6 py-16">
          <div className="mb-10 max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Ruang Lingkup Sistem
            </p>
            <h2 className="font-serif text-3xl font-bold tracking-tight">
              Modul Operasional GANZU BAKERY
            </h2>
            <p className="text-sm leading-6 text-muted-foreground">
              Dirancang khusus untuk kebutuhan harian toko roti: cepat di meja
              kasir, akurat di inventaris, dan jelas di laporan pemilik.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {coreModules.map((mod) => (
              <Card key={mod.title} className="border-border/80 shadow-xs">
                <CardHeader className="gap-2">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary">
                    <mod.icon className="size-5" aria-hidden="true" />
                  </span>
                  <CardTitle className="text-base">{mod.title}</CardTitle>
                  <CardDescription className="text-xs leading-5">
                    {mod.description}
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </section>

        {/* Arsitektur */}
        <section id="arsitektur" className="border-t bg-secondary/35">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <div className="mb-10 max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Arsitektur Teknis
              </p>
              <h2 className="font-serif text-3xl font-bold tracking-tight">
                Fondasi Modern & Terpisah
              </h2>
              <p className="text-sm leading-6 text-muted-foreground">
                Menggunakan stack modern dengan database PostgreSQL khusus GANZU
                BAKERY yang terpisah dari proyek lama.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {stackCards.map((card) => (
                <Card key={card.label} className="border-border/80 shadow-xs">
                  <CardHeader>
                    <div className="mb-1 flex items-center justify-between">
                      <Badge variant="secondary">{card.label}</Badge>
                      <card.icon
                        className="size-5 text-primary"
                        aria-hidden="true"
                      />
                    </div>
                    <CardTitle className="text-lg">{card.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2 text-sm text-muted-foreground">
                      {card.items.map((item) => (
                        <li key={item} className="flex items-center gap-2">
                          <Check
                            className="size-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
