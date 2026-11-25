"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Info } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth";
import { listRoomTypes } from "@/features/room-types/api/room-types-api";
import { getApiErrorMessage } from "@/lib/api-error";
import type { RoomInput, RoomTypeWithCount } from "@/types/room";

import { createRoom } from "../api/rooms-api";
import { RoomForm } from "./room-form";

export function CreateRoomClient() {
  const router = useRouter();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const [roomTypes, setRoomTypes] = useState<RoomTypeWithCount[]>([]);
  const [loadingTypes, setLoadingTypes] = useState(isAdmin);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;

    let active = true;

    listRoomTypes({ isActive: true, pageSize: 100 })
      .then((result) => {
        if (active) setRoomTypes(result.roomTypes);
      })
      .catch((loadError) => {
        if (!active) return;
        setLoadError(
          getApiErrorMessage(
            loadError,
            "Tidak dapat memuat tipe kamar. Pastikan backend berjalan.",
          ),
        );
      })
      .finally(() => {
        if (active) setLoadingTypes(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin]);

  async function handleSubmit(input: RoomInput) {
    setSubmitting(true);
    setSubmitError(null);

    try {
      const room = await createRoom(input);
      router.push(`/dashboard/rooms/${room.id}`);
    } catch (error) {
      setSubmitError(
        getApiErrorMessage(
          error,
          "Kamar gagal ditambahkan. Silakan coba lagi.",
        ),
      );
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
          <Link href="/dashboard/rooms">
            <ArrowLeft aria-hidden="true" />
            Kembali ke daftar kamar
          </Link>
        </Button>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Manajemen Kamar
        </p>
        <h2 className="mt-1 font-serif text-2xl font-semibold tracking-tight sm:text-3xl">
          Tambah Kamar Baru
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
          Nomor kamar harus unik. Harga, kapasitas, luas, dan fasilitas diambil
          dari tipe kamar yang dipilih.
        </p>
      </div>

      {!isAdmin ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertTitle>Hanya Admin yang dapat menambah kamar</AlertTitle>
          <AlertDescription>
            Akun Resepsionis memiliki akses baca-saja. Validasi ini juga
            diterapkan di backend, bukan hanya disembunyikan di antarmuka.
          </AlertDescription>
        </Alert>
      ) : loadingTypes ? (
        <div className="space-y-3">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : loadError ? (
        <Alert variant="destructive">
          <AlertTitle>Tipe kamar gagal dimuat</AlertTitle>
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
      ) : roomTypes.length === 0 ? (
        <Alert variant="warning">
          <AlertTitle>Belum ada tipe kamar aktif</AlertTitle>
          <AlertDescription>
            Tambahkan atau aktifkan tipe kamar terlebih dahulu sebelum membuat
            kamar baru.
          </AlertDescription>
        </Alert>
      ) : (
        <RoomForm
          mode="create"
          roomTypes={roomTypes}
          submitting={submitting}
          error={submitError}
          onSubmit={handleSubmit}
          onCancel={() => router.push("/dashboard/rooms")}
        />
      )}
    </div>
  );
}
