"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Info,
  KeyRound,
  LoaderCircle,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/features/auth";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatDateOnly, formatNumber } from "@/lib/format";
import type { UserRole } from "@/types/auth";
import type {
  CreateUserInput,
  UpdateUserInput,
  UserItem,
  UserListMeta,
} from "@/types/user";

import {
  createUser,
  deleteUser,
  listUsers,
  resetUserPassword,
  updateUser,
  updateUserStatus,
} from "../api/users-api";
import { DeleteUserDialog } from "./delete-user-dialog";
import { ResetPasswordDialog } from "./reset-password-dialog";
import { UserFormDialog } from "./user-form-dialog";

const roleBadgeStyles: Record<UserRole, { label: string; className: string }> =
  {
    ADMIN: {
      label: "Admin",
      className:
        "border-primary/30 bg-primary/10 text-primary font-semibold",
    },
    CASHIER: {
      label: "Kasir",
      className:
        "border-amber-700/25 bg-amber-500/10 text-amber-800 dark:text-amber-300 font-medium",
    },
  };

export function UsersPageClient() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const isAdmin = currentUser?.role === "ADMIN";

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search);
  const [roleFilter, setRoleFilter] = useState<UserRole | "">("");
  const [statusFilter, setStatusFilter] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);

  const [users, setUsers] = useState<UserItem[]>([]);
  const [meta, setMeta] = useState<UserListMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserItem | null>(null);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [resetTarget, setResetTarget] = useState<UserItem | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<UserItem | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [togglingId, setTogglingId] = useState<string | null>(null);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    if (!isAdmin) return;

    let active = true;

    async function load() {
      try {
        const result = await listUsers({
          q: debouncedSearch,
          role: roleFilter,
          isActive: statusFilter,
          page,
          pageSize,
        });

        if (!active) return;
        setUsers(result.users);
        setMeta(result.meta);
        setError(null);
      } catch (loadError) {
        if (!active) return;
        setError(
          getApiErrorMessage(
            loadError,
            "Gagal memuat daftar pengguna GANZU BAKERY.",
          ),
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [isAdmin, debouncedSearch, roleFilter, statusFilter, page, pageSize, refreshKey]);

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border bg-card px-6 py-16 text-center shadow-xs">
        <div className="flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertCircle className="size-7" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">
            Akses Terbatas (Khusus Admin)
          </h2>
          <p className="max-w-md text-xs leading-5 text-muted-foreground">
            Halaman Manajemen Pengguna GANZU BAKERY hanya dapat diakses oleh
            Administrator. Akun Kasir hanya memiliki akses ke fitur operasional
            toko.
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="gap-1.5">
          <Link href="/dashboard">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Kembali ke Dashboard
          </Link>
        </Button>
      </div>
    );
  }

  function openCreateDialog() {
    setEditingUser(null);
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(target: UserItem) {
    setEditingUser(target);
    setFormError(null);
    setFormOpen(true);
  }

  async function handleFormSubmit(input: CreateUserInput | UpdateUserInput) {
    setFormSubmitting(true);
    setFormError(null);

    try {
      if (editingUser) {
        await updateUser(editingUser.id, input as UpdateUserInput);
        toast({
          variant: "success",
          title: "Pengguna diperbarui",
          description: `Profil ${input.name} berhasil diperbarui.`,
        });
      } else {
        await createUser(input as CreateUserInput);
        setPage(1);
        toast({
          variant: "success",
          title: "Pengguna ditambahkan",
          description: `Akun ${input.name} berhasil dibuat.`,
        });
      }

      setFormOpen(false);
      refresh();
    } catch (submitError) {
      const message = getApiErrorMessage(
        submitError,
        "Gagal menyimpan data pengguna.",
      );
      setFormError(message);
      toast({
        variant: "error",
        title: "Gagal menyimpan pengguna",
        description: message,
      });
    } finally {
      setFormSubmitting(false);
    }
  }

  async function handleToggleStatus(target: UserItem) {
    setTogglingId(target.id);
    try {
      const nextActive = !target.isActive;
      await updateUserStatus(target.id, nextActive);
      toast({
        variant: "success",
        title: nextActive ? "Akun diaktifkan" : "Akun dinonaktifkan",
        description: `${target.name} berhasil ${nextActive ? "diaktifkan" : "dinonaktifkan"}.`,
      });
      refresh();
    } catch (toggleError) {
      toast({
        variant: "error",
        title: "Gagal mengubah status akun",
        description: getApiErrorMessage(
          toggleError,
          "Status akun tidak dapat diubah.",
        ),
      });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleResetPassword(userId: string, password: string) {
    setResetSubmitting(true);
    setResetError(null);
    try {
      await resetUserPassword(userId, password);
      setResetOpen(false);
      toast({
        variant: "success",
        title: "Password diperbarui",
        description: "Password pengguna berhasil diatur ulang.",
      });
    } catch (err) {
      const message = getApiErrorMessage(
        err,
        "Gagal mengatur ulang password pengguna.",
      );
      setResetError(message);
      toast({
        variant: "error",
        title: "Gagal reset password",
        description: message,
      });
    } finally {
      setResetSubmitting(false);
    }
  }

  async function handleDeleteConfirm(userId: string) {
    setDeleteSubmitting(true);
    setDeleteError(null);
    try {
      await deleteUser(userId);
      setDeleteOpen(false);
      setDeleteTarget(null);
      if (users.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        refresh();
      }
      toast({
        variant: "success",
        title: "Pengguna dihapus",
        description: "Akun pengguna berhasil dihapus.",
      });
    } catch (err) {
      const message = getApiErrorMessage(err, "Gagal menghapus pengguna.");
      setDeleteError(message);
      toast({
        variant: "error",
        title: "Penghapusan ditolak",
        description: message,
      });
    } finally {
      setDeleteSubmitting(false);
    }
  }

  const hasFilters = Boolean(search || roleFilter || statusFilter);
  const summary = meta?.summary ?? {
    totalUsers: users.length,
    activeAdmins: 0,
    activeCashiers: 0,
    inactiveUsers: 0,
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
            GANZU BAKERY · Administrasi
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">
              Manajemen Pengguna
            </h2>
            <Badge variant="outline" className="gap-1 text-[11px]">
              <Shield className="size-3 text-primary" aria-hidden="true" />
              Admin Only
            </Badge>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
            Kelola akun Admin dan Kasir GANZU BAKERY. Atur peran, status aktif,
            dan reset password staf toko.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={loading}
          >
            {loading ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw aria-hidden="true" />
            )}
            Muat Ulang
          </Button>
          <Button type="button" size="sm" onClick={openCreateDialog}>
            <Plus aria-hidden="true" />
            Tambah Pengguna
          </Button>
        </div>
      </header>

      {/* Peringatan isolasi DB jika BAKERY_DATABASE_URL belum aktif */}
      {meta?.bakeryDatabaseReady === false ? (
        <Alert>
          <Info aria-hidden="true" />
          <AlertTitle>Mode Pratinjau Baca-Saja (Database Hotel Terlindungi)</AlertTitle>
          <AlertDescription>
            <code>BAKERY_DATABASE_URL</code> belum dikonfigurasi di{" "}
            <code>backend/.env</code>. Daftar akun ditampilkan dalam mode baca
            saja; tambah/edit/hapus pengguna akan otomatis aktif setelah
            database Neon khusus GANZU BAKERY terhubung.
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Summary Cards */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Users className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Total Akun</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.totalUsers)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <ShieldCheck className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Admin Aktif</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.activeAdmins)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <UserCheck className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Kasir Aktif</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.activeCashiers)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
          <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <UserX className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] text-muted-foreground">Akun Nonaktif</p>
            <p className="text-lg font-semibold leading-tight tabular-nums">
              {formatNumber(summary.inactiveUsers)}
            </p>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="rounded-xl border bg-card p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_180px_180px_auto]">
          <div className="space-y-1.5">
            <Label
              htmlFor="user-search"
              className="text-xs text-muted-foreground"
            >
              Cari pengguna
            </Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="user-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Nama atau email pengguna..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="user-role-filter"
              className="text-xs text-muted-foreground"
            >
              Peran
            </Label>
            <Select
              id="user-role-filter"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as UserRole | "");
                setPage(1);
              }}
            >
              <option value="">Semua peran</option>
              <option value="ADMIN">Admin</option>
              <option value="CASHIER">Kasir</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="user-status-filter"
              className="text-xs text-muted-foreground"
            >
              Status
            </Label>
            <Select
              id="user-status-filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as "" | "true" | "false");
                setPage(1);
              }}
            >
              <option value="">Semua status</option>
              <option value="true">Aktif</option>
              <option value="false">Nonaktif</option>
            </Select>
          </div>

          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              className="w-full md:w-auto"
              onClick={() => {
                setSearch("");
                setRoleFilter("");
                setStatusFilter("");
                setPage(1);
              }}
              disabled={!hasFilters}
            >
              <X aria-hidden="true" />
              Reset
            </Button>
          </div>
        </div>
      </div>

      {/* Error State */}
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Gagal memuat pengguna</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button type="button" variant="outline" size="sm" onClick={refresh}>
              Coba Lagi
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Content */}
      {loading && users.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
          <Skeleton className="h-14 w-full rounded-xl" />
        </div>
      ) : users.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card px-6 py-14 text-center">
          <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
            <Users className="size-5" aria-hidden="true" />
          </span>
          <h3 className="mt-3 text-sm font-semibold">
            {hasFilters ? "Tidak ada pengguna yang cocok" : "Belum ada pengguna"}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-muted-foreground">
            {hasFilters
              ? "Ubah kata kunci pencarian atau reset filter untuk melihat seluruh akun."
              : "Tambahkan akun Admin atau Kasir untuk mulai mengoperasikan GANZU BAKERY POS."}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-xl border bg-card shadow-xs md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Pengguna</TableHead>
                  <TableHead>Peran</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Terdaftar</TableHead>
                  <TableHead className="pr-5 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((item) => {
                  const isSelf = item.id === currentUser?.id;
                  const roleBadge = roleBadgeStyles[item.role];

                  return (
                    <TableRow key={item.id}>
                      <TableCell className="pl-5">
                        <div className="flex flex-col">
                          <span className="font-medium text-foreground">
                            {item.name}
                            {isSelf ? (
                              <span className="ml-2 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-primary">
                                Anda
                              </span>
                            ) : null}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {item.email}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={roleBadge.className}
                        >
                          {roleBadge.label}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {item.isActive ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          >
                            Aktif
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="text-muted-foreground"
                          >
                            Nonaktif
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateOnly(item.createdAt)}
                      </TableCell>
                      <TableCell className="pr-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={() => openEditDialog(item)}
                            title="Edit pengguna"
                            aria-label={`Edit ${item.name}`}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            onClick={() => {
                              setResetTarget(item);
                              setResetError(null);
                              setResetOpen(true);
                            }}
                            title="Reset password"
                            aria-label={`Reset password ${item.name}`}
                          >
                            <KeyRound className="size-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            disabled={isSelf || togglingId === item.id}
                            onClick={() => handleToggleStatus(item)}
                            title={
                              item.isActive
                                ? "Nonaktifkan akun"
                                : "Aktifkan akun"
                            }
                            aria-label={
                              item.isActive
                                ? `Nonaktifkan ${item.name}`
                                : `Aktifkan ${item.name}`
                            }
                          >
                            {togglingId === item.id ? (
                              <LoaderCircle
                                className="size-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Power className="size-3.5" aria-hidden="true" />
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 text-destructive hover:text-destructive"
                            disabled={isSelf}
                            onClick={() => {
                              setDeleteTarget(item);
                              setDeleteError(null);
                              setDeleteOpen(true);
                            }}
                            title="Hapus akun"
                            aria-label={`Hapus ${item.name}`}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Tablet / Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {users.map((item) => {
              const isSelf = item.id === currentUser?.id;
              const roleBadge = roleBadgeStyles[item.role];

              return (
                <div
                  key={item.id}
                  className="rounded-xl border bg-card p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {item.name}
                        {isSelf ? (
                          <span className="ml-1.5 rounded bg-secondary px-1.5 py-0.5 text-[10px] text-primary">
                            Anda
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.email}
                      </p>
                    </div>
                    <Badge variant="outline" className={roleBadge.className}>
                      {roleBadge.label}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{item.isActive ? "Aktif" : "Nonaktif"}</span>
                      <span>·</span>
                      <span>{formatDateOnly(item.createdAt)}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => openEditDialog(item)}
                      >
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => {
                          setResetTarget(item);
                          setResetError(null);
                          setResetOpen(true);
                        }}
                      >
                        Password
                      </Button>
                      {!isSelf ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          disabled={togglingId === item.id}
                          onClick={() => handleToggleStatus(item)}
                        >
                          {item.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-xl border bg-card px-4 py-3 text-xs">
              <span className="text-muted-foreground">
                Halaman {meta.page} dari {meta.totalPages} ({meta.total} akun)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Sebelumnya
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Berikutnya
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {/* Dialogs */}
      <UserFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        initial={editingUser}
        isSelf={Boolean(editingUser && editingUser.id === currentUser?.id)}
        submitting={formSubmitting}
        error={formError}
        onSubmit={handleFormSubmit}
      />

      <ResetPasswordDialog
        open={resetOpen}
        user={resetTarget}
        submitting={resetSubmitting}
        error={resetError}
        onOpenChange={setResetOpen}
        onSubmit={handleResetPassword}
      />

      <DeleteUserDialog
        open={deleteOpen}
        user={deleteTarget}
        submitting={deleteSubmitting}
        error={deleteError}
        onOpenChange={setDeleteOpen}
        onConfirm={handleDeleteConfirm}
      />
    </div>
  );
}
