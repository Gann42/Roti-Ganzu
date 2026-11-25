"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BedDouble,
  Calendar,
  CheckCircle2,
  CreditCard,
  FileText,
  Mail,
  Pencil,
  Phone,
  Plus,
  Printer,
  Receipt,
  User,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/features/auth";
import { CreateInvoiceDialog, createInvoice } from "@/features/invoices";
import { PaymentFormDialog, createPayment } from "@/features/payments";
import { formatCurrency, formatDateOnly, formatDateTime } from "@/lib/format";
import type { CreateInvoiceInput } from "@/types/invoice";
import type { CreatePaymentInput } from "@/types/payment";
import type {
  ReservationDetail,
  UpdateReservationInput,
  UpdateReservationStatusInput,
} from "@/types/reservation";
import {
  getReservation,
  updateReservation,
  updateReservationStatus,
} from "../api/reservations-api";
import { ReservationFormDialog } from "./reservation-form-dialog";
import { ReservationStatusBadge } from "./reservation-status-badge";
import { ReservationStatusDialog } from "./reservation-status-dialog";

interface ReservationDetailClientProps {
  id?: string;
}

export function ReservationDetailClient({ id: propId }: ReservationDetailClientProps = {}) {
  const params = useParams();
  const id = propId ?? (typeof params?.id === "string" ? params.id : "");
  const { user } = useAuth();
  const canManage = user?.role === "ADMIN" || user?.role === "CASHIER";

  const [reservation, setReservation] = useState<ReservationDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isStatusOpen, setIsStatusOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const refresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!id) return;

    let active = true;

    async function load() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const data = await getReservation(id);
        if (!active) return;
        setReservation(data);
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Gagal memuat detail reservasi.",
        );
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    load();

    return () => {
      active = false;
    };
  }, [id, refreshKey]);

  const handleEditSubmit = async (input: UpdateReservationInput) => {
    await updateReservation(id, input);
    showToast("Data reservasi berhasil diperbarui.");
    refresh();
  };

  const handleStatusSubmit = async (
    targetId: string,
    input: UpdateReservationStatusInput,
  ) => {
    await updateReservationStatus(targetId, input);
    showToast(`Status reservasi berhasil diubah ke ${input.status}.`);
    refresh();
  };

  const handlePaymentSubmit = async (input: CreatePaymentInput) => {
    await createPayment(input);
    showToast("Pembayaran berhasil dicatat.");
    refresh();
  };

  const handleInvoiceSubmit = async (input: CreateInvoiceInput) => {
    await createInvoice(input);
    showToast("Invoice berhasil diterbitkan.");
    refresh();
  };

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
        <div className="flex items-center gap-3">
          <Skeleton className="h-9 w-24 rounded-lg" />
          <Skeleton className="h-9 w-48 rounded-lg" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-xl lg:col-span-2" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  if (errorMessage || !reservation) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 p-12 text-center">
        <h2 className="text-lg font-semibold text-destructive">
          {errorMessage ?? "Reservasi tidak ditemukan"}
        </h2>
        <Button asChild variant="outline">
          <Link href="/dashboard/reservations">
            <ArrowLeft className="mr-2 size-4" />
            Kembali ke Daftar Reservasi
          </Link>
        </Button>
      </div>
    );
  }

  const isEditable =
    reservation.status !== "CHECKED_OUT" &&
    reservation.status !== "CANCELLED";

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 lg:p-8">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-primary/20 bg-background px-4 py-3 shadow-lg dark:bg-card">
          <span className="size-2 rounded-full bg-emerald-500" />
          <span className="text-sm font-medium">{toastMessage}</span>
        </div>
      )}

      {/* Top Navigation & Action Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 gap-1.5"
          >
            <Link href="/dashboard/reservations">
              <ArrowLeft className="size-4" />
              <span>Daftar</span>
            </Link>
          </Button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-mono text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {reservation.reservationCode}
              </h1>
              <ReservationStatusBadge status={reservation.status} />
            </div>
            <p className="text-xs text-muted-foreground">
              Dibuat oleh {reservation.creator.name} ({reservation.creator.role}) •{" "}
              {formatDateTime(reservation.createdAt)}
            </p>
          </div>
        </div>

        {canManage && isEditable && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsStatusOpen(true)}
              className="h-9 gap-1.5"
            >
              <CheckCircle2 className="size-4 text-amber-600 dark:text-amber-400" />
              <span>Ubah Status</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsEditOpen(true)}
              className="h-9 gap-1.5"
            >
              <Pencil className="size-4" />
              <span>Edit Reservasi</span>
            </Button>
          </div>
        )}
      </div>

      {/* Main Grid Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Col: Tamu, Kamar, Menginap */}
        <div className="flex flex-col gap-6 lg:col-span-2">
          {/* Card Tamu & Kamar */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Tamu */}
            <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm">
              <div className="flex items-center gap-2 border-b pb-3 font-semibold text-foreground">
                <User className="size-4 text-primary" />
                <span>Informasi Tamu</span>
              </div>
              <div className="flex flex-col gap-2 text-sm">
                <div>
                  <span className="text-xs text-muted-foreground">Nama:</span>
                  <div className="font-semibold text-foreground">
                    <Link
                      href={`/dashboard/guests/${reservation.guest.id}`}
                      className="hover:underline text-primary"
                    >
                      {reservation.guest.fullName}
                    </Link>
                  </div>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Telepon:</span>
                  <div>
                    <a
                      href={`tel:${reservation.guest.phone}`}
                      className="flex items-center gap-1.5 text-foreground hover:underline"
                    >
                      <Phone className="size-3.5 text-muted-foreground" />
                      <span>{reservation.guest.phone}</span>
                    </a>
                  </div>
                </div>
                {reservation.guest.email && (
                  <div>
                    <span className="text-xs text-muted-foreground">Email:</span>
                    <div>
                      <a
                        href={`mailto:${reservation.guest.email}`}
                        className="flex items-center gap-1.5 text-foreground hover:underline"
                      >
                        <Mail className="size-3.5 text-muted-foreground" />
                        <span>{reservation.guest.email}</span>
                      </a>
                    </div>
                  </div>
                )}
                {reservation.guest.identityNumber && (
                  <div>
                    <span className="text-xs text-muted-foreground">
                      No. Identitas / KTP:
                    </span>
                    <div className="font-mono text-xs text-foreground">
                      {reservation.guest.identityNumber}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Kamar */}
            <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm">
              <div className="flex items-center gap-2 border-b pb-3 font-semibold text-foreground">
                <BedDouble className="size-4 text-primary" />
                <span>Informasi Kamar</span>
              </div>
              <div className="flex flex-col gap-2 text-sm">
                <div>
                  <span className="text-xs text-muted-foreground">Kamar:</span>
                  <div className="font-semibold text-foreground">
                    Kamar {reservation.room.roomNumber} (Lantai{" "}
                    {reservation.room.floor})
                  </div>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Tipe Kamar:</span>
                  <div className="font-medium text-foreground">
                    {reservation.room.roomType.name}
                  </div>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Kapasitas Maksimal:</span>
                  <div className="text-muted-foreground">
                    {reservation.room.roomType.capacity} Orang
                  </div>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Tarif Kamar:</span>
                  <div className="font-semibold text-primary">
                    {formatCurrency(reservation.roomPrice)} / malam
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Jadwal Menginap */}
          <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-center gap-2 border-b pb-3 font-semibold text-foreground">
              <Calendar className="size-4 text-primary" />
              <span>Jadwal Menginap</span>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-sm">
              <div>
                <span className="text-xs text-muted-foreground">Check-In:</span>
                <div className="font-semibold text-foreground">
                  {formatDateOnly(reservation.checkInDate)}
                </div>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Check-Out:</span>
                <div className="font-semibold text-foreground">
                  {formatDateOnly(reservation.checkOutDate)}
                </div>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Durasi:</span>
                <div className="font-semibold text-foreground">
                  {reservation.numberOfNights} Malam
                </div>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">Jumlah Tamu:</span>
                <div className="font-semibold text-foreground">
                  {reservation.numberOfGuests} Orang
                </div>
              </div>
            </div>

            {reservation.notes && (
              <div className="mt-3 rounded-xl bg-muted/40 p-3 text-xs">
                <span className="font-semibold text-foreground">Catatan:</span>
                <p className="mt-1 whitespace-pre-line text-muted-foreground">
                  {reservation.notes}
                </p>
              </div>
            )}
          </div>

          {/* Riwayat Pembayaran */}
          <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between border-b pb-3 font-semibold text-foreground">
              <div className="flex items-center gap-2">
                <CreditCard className="size-4 text-primary" />
                <span>Riwayat Pembayaran</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {reservation.payments.length} transaksi
                </span>
                {canManage &&
                  reservation.status !== "CANCELLED" &&
                  Number(reservation.remainingAmount) > 0 && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setIsPaymentOpen(true)}
                      className="h-7 text-xs gap-1"
                    >
                      <Plus className="size-3" />
                      Catat Bayar
                    </Button>
                  )}
              </div>
            </div>

            {reservation.payments.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Belum ada transaksi pembayaran untuk reservasi ini.
              </p>
            ) : (
              <div className="flex flex-col divide-y">
                {reservation.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between py-3 text-xs"
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="font-mono font-semibold text-foreground">
                        {p.paymentCode}
                      </span>
                      <span className="text-muted-foreground">
                        {p.paymentType} • {p.paymentMethod} •{" "}
                        {formatDateTime(p.paymentDate)}
                      </span>
                      {p.notes && (
                        <span className="italic text-muted-foreground">
                          {p.notes}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="font-bold text-foreground">
                        {formatCurrency(p.amount)}
                      </span>
                      <span
                        className={`font-semibold ${
                          p.paymentStatus === "SUCCESS"
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        {p.paymentStatus}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Biaya Tambahan (Additional Charges) */}
          {reservation.additionalCharges.length > 0 && (
            <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm">
              <div className="flex items-center gap-2 border-b pb-3 font-semibold text-foreground">
                <Receipt className="size-4 text-primary" />
                <span>Biaya Tambahan</span>
              </div>
              <div className="flex flex-col divide-y text-xs">
                {reservation.additionalCharges.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <div className="font-medium text-foreground">
                        {c.description}
                      </div>
                      <div className="text-muted-foreground">
                        {c.quantity} × {formatCurrency(c.unitPrice)}
                      </div>
                    </div>
                    <div className="font-semibold text-foreground">
                      {formatCurrency(c.totalPrice)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Col: Ringkasan Tagihan & Status Invoice */}
        <div className="flex flex-col gap-6">
          {/* Card Rincian Tagihan */}
          <div className="flex flex-col gap-4 rounded-2xl border border-primary/20 bg-card p-6 shadow-sm">
            <h2 className="border-b pb-3 font-semibold text-foreground">
              Rincian Tagihan
            </h2>

            <div className="flex flex-col gap-2.5 text-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Tarif Kamar:</span>
                <span>{formatCurrency(reservation.roomPrice)} / malam</span>
              </div>
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Subtotal ({reservation.numberOfNights} malam):</span>
                <span>{formatCurrency(reservation.subtotal)}</span>
              </div>

              {Number(reservation.discount) > 0 && (
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Diskon:</span>
                  <span>- {formatCurrency(reservation.discount)}</span>
                </div>
              )}

              {Number(reservation.tax) > 0 && (
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Pajak:</span>
                  <span>+ {formatCurrency(reservation.tax)}</span>
                </div>
              )}

              <div className="my-2 border-t pt-3 flex items-center justify-between font-bold text-foreground">
                <span>Total Tagihan:</span>
                <span className="text-lg text-primary">
                  {formatCurrency(reservation.totalAmount)}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Sudah Dibayar:</span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(reservation.paidAmount)}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-muted/40 p-3 text-sm">
                <span className="font-medium text-foreground">Sisa Tagihan:</span>
                {Number(reservation.remainingAmount) > 0 ? (
                  <span className="font-bold text-rose-600 dark:text-rose-400">
                    {formatCurrency(reservation.remainingAmount)}
                  </span>
                ) : (
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    Lunas
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Invoice Information */}
          <div className="flex flex-col gap-3 rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between border-b pb-3 font-semibold text-foreground">
              <div className="flex items-center gap-2">
                <FileText className="size-4 text-primary" />
                <span>Status Invoice</span>
              </div>
              {reservation.invoice && (
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                >
                  <Link href={`/dashboard/invoices/${reservation.invoice.id}`}>
                    <Printer className="size-3" />
                    Lihat & Cetak
                  </Link>
                </Button>
              )}
            </div>
            {reservation.invoice ? (
              <div className="flex flex-col gap-2 text-xs">
                <div>
                  <span className="text-muted-foreground">Nomor Invoice:</span>
                  <div className="font-mono font-semibold text-foreground">
                    {reservation.invoice.invoiceNumber}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Tanggal Terbit:</span>
                  <div className="font-medium text-foreground">
                    {formatDateOnly(reservation.invoice.invoiceDate)}
                  </div>
                </div>
                <div>
                  <span className="text-muted-foreground">Total Invoice:</span>
                  <div className="font-semibold text-primary">
                    {formatCurrency(reservation.invoice.totalAmount)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 text-xs">
                <p className="text-muted-foreground">
                  Invoice belum diterbitkan untuk reservasi ini.
                </p>
                {canManage && reservation.status !== "CANCELLED" && (
                  <Button
                    size="sm"
                    onClick={() => setIsInvoiceOpen(true)}
                    className="gap-1.5"
                  >
                    <FileText className="size-3.5" />
                    Terbitkan Invoice
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Form Dialog */}
      <ReservationFormDialog
        open={isEditOpen}
        reservation={reservation}
        onOpenChange={setIsEditOpen}
        onSubmit={handleEditSubmit}
      />

      {/* Status Change Dialog */}
      <ReservationStatusDialog
        open={isStatusOpen}
        reservation={reservation}
        onOpenChange={setIsStatusOpen}
        onSubmit={handleStatusSubmit}
      />

      {/* Payment Form Dialog */}
      <PaymentFormDialog
        open={isPaymentOpen}
        reservationId={reservation.id}
        defaultAmount={Number(reservation.remainingAmount)}
        onOpenChange={setIsPaymentOpen}
        onSubmit={handlePaymentSubmit}
      />

      {/* Create Invoice Dialog */}
      <CreateInvoiceDialog
        open={isInvoiceOpen}
        reservationId={reservation.id}
        reservationCode={reservation.reservationCode}
        guestName={reservation.guest.fullName}
        onOpenChange={setIsInvoiceOpen}
        onSubmit={handleInvoiceSubmit}
      />
    </div>
  );
}
