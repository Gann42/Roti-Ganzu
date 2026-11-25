"use client";

import { AlertTriangle, LoaderCircle, Trash2 } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { UserItem } from "@/types/user";

interface DeleteUserDialogProps {
  open: boolean;
  user: UserItem | null;
  submitting: boolean;
  error?: string | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (userId: string) => Promise<void>;
}

export function DeleteUserDialog({
  open,
  user,
  submitting,
  error,
  onOpenChange,
  onConfirm,
}: DeleteUserDialogProps) {
  if (!open || !user) return null;

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title="Hapus Akun Pengguna"
      description="Pastikan akun ini belum memiliki riwayat transaksi atau aktivitas."
      size="sm"
    >
      <div className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-destructive/5 p-3.5 text-xs text-foreground">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <p className="leading-5">
            Anda akan menghapus akun{" "}
            <strong className="font-semibold">{user.name}</strong> ({user.email}
            ). Jika akun ini sudah pernah memproses transaksi atau mutasi stok,
            sistem akan menolak penghapusan permanen — gunakan tombol{" "}
            <strong>Nonaktifkan</strong> sebagai gantinya.
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => onConfirm(user.id)}
            disabled={submitting}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 aria-hidden="true" />
            )}
            {submitting ? "Menghapus..." : "Hapus Pengguna"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
