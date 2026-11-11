"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BedDouble,
  BrushCleaning,
  CheckCircle2,
  CircleDollarSign,
  LoaderCircle,
  Plus,
  RefreshCw,
  Tags,
  Users,
  Wrench,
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
import { RoomStatusBadge } from "@/features/rooms/components/room-status-badge";
import { ROOM_STATUS_VALUES, roomStatusOptions } from "@/features/rooms/room-status";
import { listRooms } from "@/features/rooms/api/rooms-api";
import { listRoomTypes } from "@/features/room-types/api/room-types-api";
import { useAuth } from "@/features/auth";
import { useHasMounted } from "@/hooks/use-has-mounted";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatCurrency, formatNumber } from "@/lib/format";
import type { Room, RoomListMeta, RoomTypeWithCount } from "@/types/room";

interface OverviewData {
  rooms: Room[];
  meta: RoomListMeta;
  roomTypes: RoomTypeWithCount[];
}

const statCards = [
  {
    key: "total",
    label: "Total Kamar",
    icon: BedDouble,
    tone: "bg-primary/10 text-primary",
  },
  {
    key: "AVAILABLE",
    label: "Tersedia",
    icon: CheckCircle2,
    tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  },
  {
    key: "OCCUPIED",
    label: "Terisi",
    icon: Users,
    tone: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  },
  {
    key: "CLEANING",
    label: "Dibersihkan",
    icon: BrushCleaning,
    tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  {
    key: "MAINTENANCE",
    label: "Perawatan",
    icon: Wrench,
    tone: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  },
] as const;

function greeting() {
  const hour = new Date().getHours();

  if (hour < 11) return "Selamat pagi";
  if (hour < 15) return "Selamat siang";
  if (hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export function DashboardOverview() {
  const { user } = useAuth();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useHasMounted();
  const today = mounted
    ? new Intl.DateTimeFormat("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date())
    : "";

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const [roomResult, typeResult] = await Promise.all([
          listRooms({ page: 1, pageSize: 5 }),
          listRoomTypes(),
        ]);

        if (!active) return;

        if (!roomResult.meta) {
          throw new Error("Metadata kamar tidak tersedia.");
        }

        setData({
          rooms: roomResult.rooms,
          meta: roomResult.meta,
          roomTypes: typeResult.roomTypes,
        });
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Tidak dapat memuat ringkasan. Pastikan backend berjalan.",
          ),
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      active = false;
    };
  }, []);

  const isAdmin = user?.role === "ADMIN";

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary to-emerald-800 px-6 py-7 text-primary-foreground shadow-sm sm:px-8 sm:py-8">
        <div
          className="pointer-events-none absolute -right-10 -top-16 size-56 rounded-full border border-white/10 bg-white/5"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -bottom-20 right-24 size-52 rounded-full border border-white/10"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary-foreground/60">
              {today || "Dashboard"}
            </p>
            <h2 className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
              {greeting()}, {user?.name.split(" ")[0] ?? "Pengguna"}.
            </h2>
            <p className="max-w-xl text-sm leading-6 text-primary-foreground/75">
              Pantau ketersediaan kamar dan status fisik kamar. Status fisik
              terpisah dari ketersediaan berdasarkan tanggal reservasi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isAdmin ? (
              <Button asChild variant="secondary" size="sm">
                <Link href="/dashboard/rooms/create">
                  <Plus aria-hidden="true" />
                  Tambah Kamar
                </Link>
              </Button>
            ) : null}
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-white/25 bg-white/10 text-primary-foreground hover:bg-white/20 hover:text-primary-foreground"
            >
              <Link href="/dashboard/rooms">
                Lihat Semua Kamar
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat ringkasan</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <section className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
        {statCards.map((card) => {
          const value = data?.meta.stats[card.key] ?? 0;

          return (
            <Card key={card.key} className="gap-3 py-5">
              <CardContent className="flex items-start justify-between gap-2 px-5">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    {card.label}
                  </p>
                  {loading ? (
                    <Skeleton className="mt-2 h-7 w-12" />
                  ) : (
                    <p className="mt-1 text-2xl font-semibold tabular-nums">
                      {formatNumber(value)}
                    </p>
                  )}
                </div>
                <span
                  className={`flex size-9 items-center justify-center rounded-lg ${card.tone}`}
                >
                  <card.icon className="size-4" aria-hidden="true" />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>Kamar Terbaru</CardTitle>
              <CardDescription>
                Lima kamar pertama berdasarkan lantai dan nomor kamar.
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard/rooms">
                Semua
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-12 w-full" />
                ))}
              </div>
            ) : data && data.rooms.length > 0 ? (
              <ul className="divide-y">
                {data.rooms.map((room) => (
                  <li key={room.id}>
                    <Link
                      href={`/dashboard/rooms/${room.id}`}
                      className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-muted/60"
                    >
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-sm font-semibold text-secondary-foreground">
                        {room.roomNumber}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {room.roomType.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Lantai {room.floor} · {room.roomType.capacity} tamu ·
                          Luas {room.roomType.size} m²
                        </p>
                      </div>
                      <div className="hidden text-right sm:block">
                        <p className="text-sm font-medium tabular-nums">
                          {formatCurrency(room.roomType.price)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          per malam
                        </p>
                      </div>
                      <RoomStatusBadge status={room.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-lg border border-dashed px-4 py-10 text-center">
                <BedDouble
                  className="mx-auto mb-2 size-6 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="text-sm text-muted-foreground">
                  Belum ada kamar. Tambahkan kamar pertama untuk memulai.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Status Kamar</CardTitle>
              <CardDescription>
                Distribusi status fisik seluruh kamar.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loading || !data ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-8 w-full" />
                ))
              ) : (
                <>
                  {ROOM_STATUS_VALUES.map((status) => {
                    const option = roomStatusOptions[status];
                    const count = data.meta.stats[status];
                    const percentage =
                      data.meta.stats.total > 0
                        ? Math.round((count / data.meta.stats.total) * 100)
                        : 0;

                    return (
                      <div key={status} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-medium">
                            <span
                              className={`size-1.5 rounded-full ${option.dotClassName}`}
                            />
                            {option.label}
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {formatNumber(count)} · {percentage}%
                          </span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className={`h-full rounded-full ${option.dotClassName}`}
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <p className="pt-1 text-[11px] leading-5 text-muted-foreground">
                    Kamar dengan status selain Tersedia tidak dapat dipakai
                    untuk reservasi baru.
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-start justify-between gap-2">
              <div className="space-y-1">
                <CardTitle>Tipe Kamar</CardTitle>
                <CardDescription>Harga contoh per malam.</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link href="/dashboard/room-types">
                  <Tags aria-hidden="true" />
                  Kelola
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {loading ? (
                Array.from({ length: 3 }).map((_, index) => (
                  <Skeleton key={index} className="h-12 w-full" />
                ))
              ) : data && data.roomTypes.length > 0 ? (
                data.roomTypes.map((roomType) => (
                  <div
                    key={roomType.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-medium">
                          {roomType.name}
                        </p>
                        {!roomType.isActive ? (
                          <Badge variant="secondary" className="text-[10px]">
                            Nonaktif
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {roomType._count.rooms} kamar · {roomType.capacity} tamu
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-medium tabular-nums">
                      {formatCurrency(roomType.price)}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">
                  Belum ada tipe kamar.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      <Card className="border-dashed bg-card/60">
        <CardContent className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <CircleDollarSign className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-medium">
                Ketersediaan berdasarkan tanggal belum ditampilkan di sini
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Status kamar di dashboard adalah status fisik. Pengecekan
                bentrok tanggal akan tersedia pada modul reservasi.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => window.location.reload()}
          >
            <RefreshCw aria-hidden="true" />
            Muat Ulang
          </Button>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          Memuat data kamar...
        </div>
      ) : null}
    </div>
  );
}
