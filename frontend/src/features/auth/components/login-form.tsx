"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CircleAlert,
  Croissant,
  KeyRound,
  LoaderCircle,
  LogIn,
  Mail,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/features/auth";
import { ApiClientError, resolveApiBaseUrl } from "@/lib/api-client";
import type { ApiFailure } from "@/types/api";

function loginErrorMessage(error: unknown) {
  if (!(error instanceof ApiClientError)) {
    let targetLabel = "backend API";
    try {
      targetLabel = resolveApiBaseUrl();
    } catch (cfgError) {
      return cfgError instanceof Error
        ? cfgError.message
        : "Konfigurasi NEXT_PUBLIC_API_URL belum diatur.";
    }
    return `Tidak dapat terhubung ke backend di ${targetLabel}. Pastikan backend berjalan dan origin frontend diizinkan oleh CORS_ORIGIN.`;
  }

  if (error.status === 422) {
    const payload = error.payload as ApiFailure | undefined;
    const errors = payload?.errors;

    if (Array.isArray(errors)) {
      const messages = errors.flatMap((issue) => {
        if (!issue || typeof issue !== "object" || !("message" in issue)) {
          return [];
        }

        const message = (issue as { message?: unknown }).message;
        return typeof message === "string" ? [message] : [];
      });

      if (messages.length > 0) {
        return messages.join(" ");
      }
    }
  }

  return error.message;
}

export function LoginForm() {
  const router = useRouter();
  const { status, login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status === "authenticated") {
      router.replace("/dashboard");
    }
  }, [status, router]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await login({ email: email.trim(), password });
    } catch (loginError) {
      setError(loginErrorMessage(loginError));
      setSubmitting(false);
    }
  }

  const busy = submitting || status === "loading";
  const busyLabel = submitting ? "Memproses..." : "Memeriksa sesi...";

  return (
    <div className="w-full max-w-[400px]">
      <div className="mb-8 flex items-center gap-2.5 lg:hidden">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Croissant className="size-[18px]" aria-hidden="true" />
        </span>
        <div className="leading-none">
          <p className="font-serif text-[15px] font-semibold tracking-tight text-foreground">
            GANZU BAKERY
          </p>
          <p className="mt-1 text-[9px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
            Bakery POS
          </p>
        </div>
      </div>

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
          GANZU BAKERY · Point of Sale
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em] text-foreground">
          Masuk ke akun Anda
        </h1>
        <p className="mt-1.5 text-[13px] leading-6 text-muted-foreground">
          Gunakan akun Admin atau Kasir yang terdaftar untuk membuka kasir dan
          panel pengelolaan toko.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="admin@ganzubakery.local"
              className="h-11 pl-9"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <KeyRound
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Masukkan password"
              className="h-11 pl-9"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-danger/25 bg-danger/[0.06] px-3.5 py-3 text-[13px] leading-5 text-[#8f352c]"
          >
            <CircleAlert
              className="mt-0.5 size-4 shrink-0 text-danger"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        ) : null}

        <Button
          type="submit"
          className="h-10 w-full"
          disabled={busy}
        >
          {busy ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <LogIn aria-hidden="true" />
          )}
          {busy ? busyLabel : "Masuk ke POS"}
        </Button>
      </form>

      <p className="mt-6 text-center text-[11px] leading-5 text-muted-foreground">
        Sesi aman tersimpan pada cookie HTTP-only. Kembali ke{" "}
        <Link
          href="/"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          beranda GANZU BAKERY
        </Link>
        .
      </p>
    </div>
  );
}
