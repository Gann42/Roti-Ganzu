"use client";

import { useState } from "react";
import { KeyRound, LoaderCircle } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { UserItem } from "@/types/user";

interface ResetPasswordDialogProps {
  open: boolean;
  user: UserItem | null;
  submitting: boolean;
  error?: string | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (userId: string, password: string) => Promise<void>;
}

export function ResetPasswordDialog(props: ResetPasswordDialogProps) {
  if (!props.open || !props.user) return null;

  return (
    <ResetPasswordContent
      key={props.user.id}
      {...props}
      user={props.user}
    />
  );
}

function ResetPasswordContent({
  user,
  submitting,
  error,
  onOpenChange,
  onSubmit,
}: ResetPasswordDialogProps & { user: UserItem }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    if (password.length < 8) {
      setValidationError("Password baru minimal 8 karakter.");
      return;
    }

    if (password !== confirmPassword) {
      setValidationError("Konfirmasi password tidak cocok.");
      return;
    }

    await onSubmit(user.id, password);
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title="Reset Password Pengguna"
      description={`Atur ulang password untuk ${user.name} (${user.email}).`}
      size="sm"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error || validationError ? (
          <Alert variant="destructive">
            <AlertDescription>{validationError ?? error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="reset-password">Password baru *</Label>
          <Input
            id="reset-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimal 8 karakter"
            maxLength={100}
            disabled={submitting}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="reset-confirm-password">Konfirmasi password *</Label>
          <Input
            id="reset-confirm-password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Ulangi password baru"
            maxLength={100}
            disabled={submitting}
            required
          />
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Batal
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <KeyRound aria-hidden="true" />
            )}
            {submitting ? "Menyimpan..." : "Simpan Password"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
