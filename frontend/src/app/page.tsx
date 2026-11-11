import type { LucideIcon } from "lucide-react";
import {
  ArrowRight,
  ArrowUpRight,
  BedDouble,
  CalendarDays,
  Check,
  CreditCard,
  Database,
  FileText,
  LayoutTemplate,
  ServerCog,
  ShieldCheck,
  Sparkles,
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
import { siteConfig } from "@/config/site";

interface Layer {
  icon: LucideIcon;
  name: string;
  detail: string;
}

const layers: Layer[] = [
  {
    icon: LayoutTemplate,
    name: "Frontend",
    detail: "Next.js App Router · TypeScript",
  },
  {
    icon: ServerCog,
    name: "Backend API",
    detail: "Express 5 · REST · Zod",
  },
  {
    icon: Database,
    name: "Database",
    detail: "PostgreSQL · Prisma 7",
  },
];

interface Foundation {
  icon: LucideIcon;
  label: string;
  title: string;
  description: string;
  items: string[];
}

const foundations: Foundation[] = [
  {
    icon: LayoutTemplate,
    label: "Frontend",
    title: "Antarmuka Next.js",
    description:
      "App Router, TypeScript strict, Tailwind CSS, serta komponen shadcn/ui yang konsisten.",
    items: [
      "Next.js App Router + TypeScript",
      "Tailwind CSS v4 & shadcn/ui",
      "Lucide React untuk ikon",
      "Struktur per fitur di src/features",
    ],
  },
  {
    icon: ServerCog,
    label: "Backend",
    title: "REST API modular",
    description:
      "Express dengan pemisahan route, controller, service, dan validasi environment.",
    items: [
      "Express 5 + TypeScript",
      "Modul fitur mandiri",
      "Validasi environment dengan Zod",
      "Response envelope dan error handler",
    ],
  },
  {
    icon: Database,
    label: "Data",
    title: "PostgreSQL + Prisma",
    description:
      "Satu sumber data dengan migration, generated client, dan alur kerja yang terdokumentasi.",
    items: [
      "PostgreSQL 17 via Docker Compose",
      "Prisma ORM 7 & driver adapter",
      "Migration dan seed terarah",
      "Skema awal siap dikembangkan",
    ],
  },
];

const principles = [
  "Frontend dan backend dikembangkan serta dideploy secara terpisah.",
  "Kontrak API, error, dan validasi dijaga konsisten sejak awal.",
  "Setiap fitur baru memiliki folder modulnya sendiri.",
];

interface PlannedModule {
  icon: LucideIcon;
  title: string;
  description: string;
}

const plannedModules: PlannedModule[] = [
  {
    icon: ShieldCheck,
    title: "Autentikasi & RBAC",
    description: "Login, peran admin, dan resepsionis.",
  },
  {
    icon: BedDouble,
    title: "Kamar",
    description: "Tipe kamar, ketersediaan, dan status.",
  },
  {
    icon: Users,
    title: "Tamu",
    description: "Profil dan riwayat menginap.",
  },
  {
    icon: CalendarDays,
    title: "Reservasi",
    description: "Booking, check-in, dan check-out.",
  },
  {
    icon: CreditCard,
    title: "Pembayaran",
    description: "Deposit, pelunasan, dan invoice.",
  },
  {
    icon: FileText,
    title: "Laporan",
    description: "Operasional harian dan pendapatan.",
  },
];

function SectionIntro({
  badge,
  title,
  description,
}: {
  badge: string;
  title: string;
  description: string;
}) {
  return (
    <div className="max-w-2xl">
      <Badge
        variant="outline"
        className="border-primary/20 bg-primary/5 text-primary"
      >
        {badge}
      </Badge>
      <h2 className="mt-4 font-serif text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
        {title}
      </h2>
      <p className="mt-3 leading-7 text-muted-foreground">{description}</p>
    </div>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden border-b">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-hero-grid"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-[-12rem] size-[32rem] rounded-full bg-primary/10 blur-3xl"
      />

      <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:py-28">
        <div>
          <Badge
            variant="outline"
            className="border-primary/20 bg-background/70 text-primary backdrop-blur"
          >
            <Sparkles aria-hidden="true" />
            Fondasi Proyek · v0.1.0
          </Badge>

          <h1 className="mt-6 max-w-3xl font-serif text-4xl leading-[1.05] tracking-tight text-balance sm:text-5xl lg:text-6xl">
            Operasional hotel,{" "}
            <span className="text-primary">tumbuh terarah</span> dari fondasi
            yang rapi.
          </h1>

          <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground md:text-lg">
            Pohon Inn dibangun sebagai monorepo dengan batas yang jelas antara
            antarmuka Next.js, REST API Express, dan data PostgreSQL melalui
            Prisma.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <a href="#fondasi">
                Lihat fondasi
                <ArrowRight aria-hidden="true" />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a
                href={siteConfig.apiHealthUrl}
                target="_blank"
                rel="noreferrer"
              >
                Cek API
                <ArrowUpRight aria-hidden="true" />
              </a>
            </Button>
          </div>

          <p className="mt-4 text-xs text-muted-foreground">
            Fondasi saja — fitur bisnis akan ditambahkan bertahap.
          </p>
        </div>

        <Card className="relative overflow-hidden rounded-3xl border-primary/15 bg-card/85 py-0 shadow-xl shadow-primary/5 backdrop-blur">
          <CardHeader className="border-b border-primary/10 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent px-6 py-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
                  Arsitektur
                </p>
                <CardTitle className="mt-2 font-serif text-xl">
                  Satu alur, tiga lapisan
                </CardTitle>
              </div>
              <Badge
                variant="secondary"
                className="bg-primary/10 text-primary"
              >
                Fondasi
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-3 px-6 py-6">
            {layers.map((layer) => (
              <div
                key={layer.name}
                className="flex items-center gap-3 rounded-xl border border-border/80 bg-background/70 p-3"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                  <layer.icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{layer.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {layer.detail}
                  </p>
                </div>
                <span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary">
                  siap
                </span>
              </div>
            ))}

            <div className="rounded-xl border border-dashed border-primary/20 bg-primary/5 p-3.5">
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                Monorepo
              </p>
              <p className="mt-1.5 font-mono text-xs text-foreground/80">
                frontend/ · backend/ · docs/
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}

function FoundationSection() {
  return (
    <section id="fondasi" className="mx-auto w-full max-w-6xl px-6 py-20">
      <SectionIntro
        badge="Fondasi teknis"
        title="Tiga lapisan, satu fondasi."
        description="Konfigurasi awal disiapkan agar tim dapat mulai dari struktur yang konsisten, bukan dari nol."
      />

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {foundations.map((foundation) => (
          <Card
            key={foundation.label}
            className="rounded-2xl border-border/80 bg-card/70 transition duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5"
          >
            <CardHeader>
              <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <foundation.icon className="size-5" aria-hidden="true" />
              </span>
              <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                {foundation.label}
              </p>
              <CardTitle className="font-serif text-xl">
                {foundation.title}
              </CardTitle>
              <CardDescription className="leading-6">
                {foundation.description}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2.5 text-sm">
                {foundation.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span className="text-muted-foreground">{item}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}

function ArchitectureSection() {
  return (
    <section id="arsitektur" className="border-y bg-muted/30">
      <div className="mx-auto w-full max-w-6xl px-6 py-20">
        <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <SectionIntro
              badge="Struktur monorepo"
              title="Batas jelas, ruang untuk tumbuh."
              description="Frontend dan backend hidup dalam satu repositori, tetapi tetap dapat dijalankan, diuji, dan dideploy secara mandiri."
            />

            <ul className="mt-7 space-y-3 text-sm">
              {principles.map((principle) => (
                <li key={principle} className="flex items-start gap-3">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Check className="size-3" aria-hidden="true" />
                  </span>
                  <span className="leading-6 text-muted-foreground">
                    {principle}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <Card className="overflow-hidden rounded-2xl py-0">
            <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-3">
              <span className="size-2.5 rounded-full bg-red-400/80" />
              <span className="size-2.5 rounded-full bg-amber-400/80" />
              <span className="size-2.5 rounded-full bg-emerald-500/80" />
              <span className="ml-2 font-mono text-xs text-muted-foreground">
                pohon-inn/
              </span>
            </div>
            <pre className="overflow-x-auto p-5 font-mono text-xs leading-7 text-muted-foreground">
              <code>{`pohon-inn/
├─ frontend/        Next.js App Router + shadcn/ui
├─ backend/         Express + Prisma + PostgreSQL
├─ docs/            arsitektur, API, dan database
├─ compose.yaml     PostgreSQL lokal
└─ package.json     npm workspaces`}</code>
            </pre>
          </Card>
        </div>
      </div>
    </section>
  );
}

function ModulesSection() {
  return (
    <section id="modul" className="mx-auto w-full max-w-6xl px-6 py-20">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <SectionIntro
          badge="Roadmap modular"
          title="Fitur menyusul, bukan sekaligus."
          description="Fondasi ini sengaja berhenti di konfigurasi. Modul bisnis akan masuk satu per satu setelah kontrak data dan API disepakati."
        />
        <Badge
          variant="outline"
          className="w-fit border-primary/20 bg-primary/5 text-primary"
        >
          Direncanakan
        </Badge>
      </div>

      <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {plannedModules.map((module) => (
          <div
            key={module.title}
            className="group flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/30 hover:bg-accent/30"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
              <module.icon className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{module.title}</p>
              <p className="text-xs text-muted-foreground">
                {module.description}
              </p>
            </div>
            <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground/70">
              nanti
            </span>
          </div>
        ))}
      </div>

      <p className="mt-6 text-xs text-muted-foreground">
        Belum ada CRUD, autentikasi, atau alur reservasi pada tahap ini. Lihat
        docs/ROADMAP.md untuk urutan pengembangan.
      </p>
    </section>
  );
}

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <FoundationSection />
        <ArchitectureSection />
        <ModulesSection />
      </main>
      <SiteFooter />
    </div>
  );
}
