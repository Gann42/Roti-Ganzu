"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Croissant,
  KeyRound,
  LoaderCircle,
  LogIn,
  Mail,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth";
import { ApiClientError, resolveApiBaseUrl } from "@/lib/api-client";
import type { ApiFailure } from "@/types/api";

function loginErrorMessage(error: unknown) {
  if (!(error instanceof ApiClientError)) {
    return `Tidak dapat terhubung ke backend di ${resolveApiBaseUrl()}. Pastikan backend berjalan dan origin frontend diizinkan oleh CORS_ORIGIN.`;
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
    <Card className="w-full max-w-md border-border/80 shadow-md">
      <CardHeader className="gap-2">
        <div className="mb-1 flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
          <Croissant className="size-6" aria-hidden="true" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          GANZU BAKERY · Point of Sale
        </p>
        <CardTitle className="font-serif text-2xl">
          Masuk ke GANZU BAKERY
        </CardTitle>
        <CardDescription>
          Gunakan akun Admin atau Kasir yang terdaftar untuk membuka kasir dan
          panel pengelolaan toko.
        </CardDescription>
      </CardHeader>

      <form action="/login" method="get" onSubmit={handleSubmit} noValidate>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="email" className="text-sm font-medium">
              Email
            </label>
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
                className="pl-9"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="password" className="text-sm font-medium">
              Password
            </label>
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
                className="pl-9"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
          </div>

          {error ? (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          ) : null}
        </CardContent>

        <CardFooter className="mt-6 flex-col gap-3">
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <LogIn aria-hidden="true" />
            )}
            {busy ? busyLabel : "Masuk ke POS"}
          </Button>
          <p className="text-center text-xs leading-5 text-muted-foreground">
            Sesi aman tersimpan pada cookie HTTP-only. Kembali ke{" "}
            <Link
              href="/"
              className="underline underline-offset-4 hover:text-foreground"
            >
              beranda GANZU BAKERY
            </Link>
            .
          </p>
        </CardFooter>
      </form>
    </Card>
  );
}
