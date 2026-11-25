"use client";

import { useState } from "react";
import { LoaderCircle, Save } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { UserRole } from "@/types/auth";
import type { CreateUserInput, UpdateUserInput, UserItem } from "@/types/user";

interface UserFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: UserItem | null;
  isSelf?: boolean;
  submitting: boolean;
  error?: string | null;
  onSubmit: (input: CreateUserInput | UpdateUserInput) => Promise<void>;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function UserFormDialog(props: UserFormDialogProps) {
  if (!props.open) return null;

  return <UserFormContent key={props.initial?.id ?? "new-user"} {...props} />;
}

function UserFormContent({
  onOpenChange,
  initial,
  isSelf = false,
  submitting,
  error,
  onSubmit,
}: UserFormDialogProps) {
  const isEditing = Boolean(initial);

  const [name, setName] = useState(initial?.name ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [role, setRole] = useState<UserRole>(initial?.role ?? "CASHIER");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function clearError(field: string) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextErrors: Record<string, string> = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      nextErrors.name = "Nama pengguna minimal 2 karakter.";
    } else if (trimmedName.length > 100) {
      nextErrors.name = "Nama pengguna maksimal 100 karakter.";
    }

    if (!trimmedEmail) {
      nextErrors.email = "Email wajib diisi.";
    } else if (!emailPattern.test(trimmedEmail)) {
      nextErrors.email = "Format email tidak valid.";
    }

    if (!isEditing) {
      if (password.length < 8) {
        nextErrors.password = "Password minimal 8 karakter.";
      }
      if (password !== confirmPassword) {
        nextErrors.confirmPassword = "Konfirmasi password tidak cocok.";
      }
    }

    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (isEditing) {
      await onSubmit({
        name: trimmedName,
        email: trimmedEmail,
        role,
      });
    } else {
      await onSubmit({
        name: trimmedName,
        email: trimmedEmail,
        password,
        role,
        isActive: true,
      });
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!submitting) onOpenChange(nextOpen);
      }}
      title={isEditing ? `Edit Pengguna · ${initial?.name}` : "Tambah Pengguna Baru"}
      description={
        isEditing
          ? "Perbarui nama, email, atau peran pengguna GANZU BAKERY."
          : "Buat akun Admin atau Kasir baru untuk operasional GANZU BAKERY."
      }
      size="md"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="user-name">
            Nama lengkap <span className="text-destructive">*</span>
          </Label>
          <Input
            id="user-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearError("name");
            }}
            placeholder="Contoh: Rina Kasir"
            maxLength={100}
            aria-invalid={Boolean(fieldErrors.name)}
            disabled={submitting}
            required
          />
          {fieldErrors.name ? (
            <p className="text-xs text-destructive">{fieldErrors.name}</p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="user-email">
            Email login <span className="text-destructive">*</span>
          </Label>
          <Input
            id="user-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              clearError("email");
            }}
            placeholder="kasir@ganzubakery.local"
            maxLength={255}
            aria-invalid={Boolean(fieldErrors.email)}
            disabled={submitting}
            required
          />
          {fieldErrors.email ? (
            <p className="text-xs text-destructive">{fieldErrors.email}</p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="user-role">
            Peran (Role) <span className="text-destructive">*</span>
          </Label>
          <Select
            id="user-role"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            disabled={submitting || isSelf}
          >
            <option value="CASHIER">Kasir (Operasional POS & Stok)</option>
            <option value="ADMIN">Admin (Akses Penuh Toko)</option>
          </Select>
          {isSelf ? (
            <p className="text-xs text-muted-foreground">
              Anda tidak dapat menurunkan peran akun Anda sendiri.
            </p>
          ) : null}
        </div>

        {!isEditing ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="user-password">
                Password <span className="text-destructive">*</span>
              </Label>
              <Input
                id="user-password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearError("password");
                }}
                placeholder="Minimal 8 karakter"
                maxLength={100}
                aria-invalid={Boolean(fieldErrors.password)}
                disabled={submitting}
                required
              />
              {fieldErrors.password ? (
                <p className="text-xs text-destructive">
                  {fieldErrors.password}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="user-confirm-password">
                Konfirmasi password <span className="text-destructive">*</span>
              </Label>
              <Input
                id="user-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  clearError("confirmPassword");
                }}
                placeholder="Ulangi password"
                maxLength={100}
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                disabled={submitting}
                required
              />
              {fieldErrors.confirmPassword ? (
                <p className="text-xs text-destructive">
                  {fieldErrors.confirmPassword}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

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
              <Save aria-hidden="true" />
            )}
            {submitting
              ? "Menyimpan..."
              : isEditing
                ? "Simpan Perubahan"
                : "Tambah Pengguna"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
