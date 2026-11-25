"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Info,
  Mail,
  Pencil,
  Phone,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatDateOnly, formatDateTime, formatNumber } from "@/lib/format";
import type { GuestInput, GuestWithCount } from "@/types/guest";

import { getGuest, updateGuest } from "../api/guests-api";
import { DeleteGuestDialog } from "./delete-guest-dialog";
import { GuestFormDialog } from "./guest-form-dialog";

export function GuestDetailClient() {
  const params = useParams<{ id: string }>();
  const guestId = params.id;
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const canManage =
    user?.role === "ADMIN" || user?.role === "CASHIER";

  const [guest, setGuest] = useState<GuestWithCount | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [editOpen, setEditOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const refresh = useCallback(() => setRefreshKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const data = await getGuest(guestId);

        if (!active) return;
        setGuest(data);
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Tidak dapat memuat detail tamu. Pastikan backend berjalan.",
          ),
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [guestId, refreshKey]);

  async function handleUpdate(input: GuestInput) {
    if (!guest) return;

    setSubmitting(true);
    setFormError(null);

    try {
      await updateGuest(guest.id, input);
      setEditOpen(false);
      refresh();
      toast({
        variant: "success",
        title: "Data tamu diperbarui",
        description: `Perubahan data ${input.fullName} berhasil disimpan.`,
      });
    } catch (updateError) {
      const message = getApiErrorMessage(
        updateError,
        "Perubahan data tamu gagal disimpan. Silakan coba lagi.",
      );

      setFormError(message);
      toast({
        variant: "error",
        title: "Gagal menyimpan data tamu",
        description: message,
      });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !guest) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-44" />
        <Skeleton className="h-16 w-full" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-80 w-full lg:col-span-2" />
          <Skeleton className="h-80 w-full" />
        </div>
      </div>
    );
  }

  if (error || !guest) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <Alert variant="destructive">
          <AlertTitle>Detail tamu tidak tersedia</AlertTitle>
          <AlertDescription>
            {error ?? "Tamu tidak ditemukan."}
          </AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href="/dashboard/guests">
              <ArrowLeft aria-hidden="true" />
              Kembali
            </Link>
          </Button>
          <Button type="button" onClick={refresh}>
            <RefreshCw aria-hidden="true" />
            Coba Lagi
          </Button>
        </div>
      </div>
    );
  }

  const reservationCount = guest._count.reservations;

  return (
    <div className="space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/dashboard/guests">
            <ArrowLeft aria-hidden="true" />
            Kembali ke daftar tamu
          </Link>
        </Button>

        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              Detail Tamu
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <h2 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
                {guest.fullName}
              </h2>
              {reservationCount > 0 ? (
                <Badge
                  variant="outline"
                  className="border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                >
                  <ShieldCheck aria-hidden="true" />
                  Dilindungi
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  Belum ada reservasi
                </Badge>
              )}
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Terdaftar {formatDateOnly(guest.createdAt)} ·{" "}
              {formatNumber(reservationCount)} riwayat reservasi
            </p>
          </div>

          {canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setFormError(null);
                  setEditOpen(true);
                }}
              >
                <Pencil aria-hidden="true" />
                Edit Tamu
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 aria-hidden="true" />
                Hapus
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Informasi Tamu</CardTitle>
            <CardDescription>
              Identitas dan kontak yang tersimpan pada data tamu.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Nama lengkap</dt>
                <dd className="mt-0.5 text-sm font-medium">{guest.fullName}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="mt-0.5 text-sm font-medium">
                  {guest.email ? (
                    <a
                      href={`mailto:${guest.email}`}
                      className="break-all hover:underline"
                    >
                      {guest.email}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">Belum diisi</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Telepon</dt>
                <dd className="mt-0.5 text-sm font-medium">
                  <a href={`tel:${guest.phone}`} className="hover:underline">
                    {guest.phone}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Nomor identitas
                </dt>
                <dd className="mt-0.5 text-sm font-medium tabular-nums">
                  {guest.identityNumber || (
                    <span className="text-muted-foreground">Belum diisi</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Dibuat</dt>
                <dd className="mt-0.5 text-sm font-medium">
                  {formatDateTime(guest.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Terakhir diperbarui
                </dt>
                <dd className="mt-0.5 text-sm font-medium">
                  {formatDateTime(guest.updatedAt)}
                </dd>
              </div>
            </dl>

            <div>
              <p className="text-xs text-muted-foreground">Alamat</p>
              <p className="mt-1 whitespace-pre-line text-sm leading-6">
                {guest.address || "Belum ada alamat untuk tamu ini."}
              </p>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Kontak Cepat</CardTitle>
              <CardDescription>
                Hubungi tamu melalui email atau telepon.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <a
                href={guest.email ? `mailto:${guest.email}` : undefined}
                aria-disabled={!guest.email}
                className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2.5 text-sm transition-colors hover:bg-muted/60 aria-disabled:pointer-events-none aria-disabled:opacity-60"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Mail className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] text-muted-foreground">
                    Email
                  </span>
                  <span className="block truncate font-medium">
                    {guest.email || "Belum diisi"}
                  </span>
                </span>
              </a>
              <a
                href={`tel:${guest.phone}`}
                className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2.5 text-sm transition-colors hover:bg-muted/60"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Phone className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] text-muted-foreground">
                    Telepon
                  </span>
                  <span className="block font-medium">{guest.phone}</span>
                </span>
              </a>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Riwayat Reservasi</CardTitle>
              <CardDescription>
                Perlindungan data reservasi yang terkait dengan tamu ini.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3 rounded-lg bg-muted/40 px-3 py-3">
                <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                  <CalendarDays className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-lg font-semibold leading-tight tabular-nums">
                    {formatNumber(reservationCount)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    total reservasi
                  </p>
                </div>
              </div>

              {reservationCount > 0 ? (
                <Alert variant="warning">
                  <Info aria-hidden="true" />
                  <AlertDescription>
                    Tamu ini tidak dapat dihapus selama masih memiliki riwayat
                    reservasi. Daftar detail reservasi belum disediakan oleh
                    endpoint tamu dan akan tampil pada modul Reservasi.
                  </AlertDescription>
                </Alert>
              ) : (
                <p className="text-sm leading-6 text-muted-foreground">
                  Tamu ini belum memiliki reservasi sehingga dapat dihapus
                  permanen bila diperlukan.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <GuestFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        initial={guest}
        submitting={submitting}
        error={formError}
        onSubmit={handleUpdate}
      />

      <DeleteGuestDialog
        key={guest.id}
        guest={guest}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={() => {
          router.push("/dashboard/guests");
        }}
      />
    </div>
  );
}
