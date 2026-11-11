import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-muted/30 px-6 py-20">
      <div className="w-full max-w-md text-center">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          Error 404
        </p>
        <p className="mt-4 font-serif text-7xl font-semibold tracking-tight">
          404
        </p>
        <h1 className="mt-4 font-serif text-2xl font-semibold">
          Halaman tidak ditemukan
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Tautan ini belum tersedia. Kembali ke beranda untuk melihat fondasi
          proyek Pohon Inn.
        </p>
        <Button asChild className="mt-8">
          <Link href="/">
            <ArrowLeft aria-hidden="true" />
            Kembali ke beranda
          </Link>
        </Button>
      </div>
    </main>
  );
}
