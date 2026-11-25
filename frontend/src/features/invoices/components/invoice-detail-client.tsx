"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  LoaderCircle,
  Mail,
  MapPin,
  Phone,
  Printer,
  Trees,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getInvoice } from "@/features/invoices/api/invoices-api";
import {
  formatCurrency,
  formatDate,
  formatDateTime,
} from "@/lib/format";
import type { InvoiceDetail } from "@/types/invoice";

interface InvoiceDetailClientProps {
  invoiceId?: string;
}

export function InvoiceDetailClient({ invoiceId: propId }: InvoiceDetailClientProps = {}) {
  const params = useParams();
  const invoiceId = propId ?? (typeof params?.id === "string" ? params.id : "");
  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    getInvoice(invoiceId)
      .then((data) => {
        if (!active) return;
        setInvoice(data);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Gagal memuat detail invoice.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [invoiceId]);

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-3">
        <LoaderCircle className="size-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Memuat dokumen invoice...</p>
      </div>
    );
  }

  if (errorMessage || !invoice) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16">
        <div className="flex size-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertCircle className="size-8" />
        </div>
        <div className="text-center">
          <h2 className="text-lg font-semibold">Gagal Memuat Invoice</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {errorMessage || "Invoice tidak ditemukan."}
          </p>
        </div>
        <Button asChild variant="outline" className="gap-2">
          <Link href="/dashboard/invoices">
            <ArrowLeft className="size-4" />
            Kembali ke Daftar Invoice
          </Link>
        </Button>
      </div>
    );
  }

  const { reservation } = invoice;
  const remaining = Number(reservation.remainingAmount);
  const paid = Number(reservation.paidAmount);
  const total = Number(invoice.totalAmount);
  const isSettled = remaining <= 0;

  // Hitung jumlah malam menginap
  const checkIn = new Date(reservation.checkInDate);
  const checkOut = new Date(reservation.checkOutDate);
  const nights = Math.max(
    1,
    Math.round((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)),
  );

  return (
    <div className="space-y-6">
      {/* Top action bar - Hidden when printing */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href="/dashboard/invoices">
              <ArrowLeft className="size-4" />
              Kembali
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight">
              Invoice #{invoice.invoiceNumber}
            </h1>
            {isSettled ? (
              <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700">
                Lunas
              </Badge>
            ) : (
              <Badge variant="secondary" className="text-amber-800 bg-amber-100">
                Belum Lunas
              </Badge>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="gap-2"
          >
            <Link href={`/dashboard/reservations/${reservation.id}`}>
              <CalendarDays className="size-4" />
              Lihat Reservasi
            </Link>
          </Button>
          <Button
            onClick={handlePrint}
            size="sm"
            className="gap-2 shadow-sm"
          >
            <Printer className="size-4" />
            Cetak / Simpan PDF
          </Button>
        </div>
      </div>

      {/* Printable Invoice Container */}
      <div
        id="invoice-document"
        className="rounded-xl border bg-card p-6 shadow-sm md:p-10 print:border-none print:shadow-none print:p-0 print:m-0 print:bg-white print:text-black"
      >
        {/* Invoice Header */}
        <div className="flex flex-col justify-between gap-6 border-b pb-8 sm:flex-row sm:items-start print:border-b-2 print:border-gray-800 print:pb-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 text-primary print:text-black">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary print:border print:border-black">
                <Trees className="size-6" />
              </span>
              <div>
                <h2 className="font-serif text-2xl font-bold tracking-tight">
                  Pohon Inn Hotel
                </h2>
                <p className="text-xs uppercase tracking-widest text-muted-foreground print:text-gray-600">
                  Hotel Management & Resort
                </p>
              </div>
            </div>
            <div className="text-xs text-muted-foreground print:text-gray-600 space-y-0.5 pt-1">
              <p className="flex items-center gap-1.5">
                <MapPin className="size-3.5" />
                Jl. Oro-Oro Ombo No. 9, Kota Batu, Jawa Timur
              </p>
              <p className="flex items-center gap-1.5">
                <Phone className="size-3.5" />
                +62 (341) 596-111 | reservations@pohoninn.com
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right space-y-1">
            <div className="inline-block rounded-md bg-muted px-3 py-1 font-mono text-xs font-bold tracking-wider text-primary print:bg-gray-100 print:text-black">
              INVOICE RESMI
            </div>
            <h3 className="font-mono text-xl font-bold tracking-tight text-foreground print:text-black">
              {invoice.invoiceNumber}
            </h3>
            <p className="text-xs text-muted-foreground print:text-gray-600">
              Tanggal Diterbitkan:{" "}
              <span className="font-medium text-foreground print:text-black">
                {formatDate(invoice.invoiceDate)}
              </span>
            </p>
            <p className="text-xs text-muted-foreground print:text-gray-600">
              Kode Reservasi:{" "}
              <span className="font-mono font-semibold text-foreground print:text-black">
                {reservation.reservationCode}
              </span>
            </p>
          </div>
        </div>

        {/* Client & Stay Information */}
        <div className="grid grid-cols-1 gap-6 py-8 sm:grid-cols-2 print:py-6">
          {/* Bill To */}
          <div className="rounded-lg border bg-muted/20 p-4 print:border print:border-gray-300">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground print:text-gray-600">
              Ditagihkan Kepada:
            </span>
            <h4 className="mt-2 text-base font-bold text-foreground print:text-black">
              {reservation.guest.fullName}
            </h4>
            <div className="mt-2 space-y-1 text-xs text-muted-foreground print:text-gray-700">
              <p className="flex items-center gap-2">
                <Phone className="size-3.5" />
                {reservation.guest.phone}
              </p>
              {reservation.guest.email && (
                <p className="flex items-center gap-2">
                  <Mail className="size-3.5" />
                  {reservation.guest.email}
                </p>
              )}
              {reservation.guest.address && (
                <p className="flex items-center gap-2">
                  <MapPin className="size-3.5" />
                  {reservation.guest.address}
                </p>
              )}
            </div>
          </div>

          {/* Stay Info */}
          <div className="rounded-lg border bg-muted/20 p-4 print:border print:border-gray-300">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground print:text-gray-600">
              Detail Menginap:
            </span>
            <div className="mt-2 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground print:text-gray-600">Kamar:</span>
                <span className="font-semibold text-foreground print:text-black">
                  Kamar {reservation.room.roomNumber} ({reservation.room.roomType.name})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground print:text-gray-600">Check-In:</span>
                <span className="font-medium text-foreground print:text-black">
                  {formatDate(reservation.checkInDate)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground print:text-gray-600">Check-Out:</span>
                <span className="font-medium text-foreground print:text-black">
                  {formatDate(reservation.checkOutDate)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground print:text-gray-600">Durasi & Tamu:</span>
                <span className="font-medium text-foreground print:text-black">
                  {nights} Malam • {reservation.numGuests} Tamu
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Itemized Charges Table */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground print:text-gray-600">
            Rincian Biaya
          </h4>
          <div className="rounded-lg border print:border-gray-300 overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/50 print:bg-gray-100">
                <TableRow>
                  <TableHead className="pl-4">Item / Layanan</TableHead>
                  <TableHead className="text-center">Kuantitas</TableHead>
                  <TableHead className="text-right">Tarif Satuan</TableHead>
                  <TableHead className="pr-4 text-right">Total Biaya</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {/* Room rate row */}
                <TableRow>
                  <TableCell className="pl-4 font-medium">
                    <div>
                      <span>Sewa Kamar {reservation.room.roomType.name}</span>
                      <p className="text-[11px] text-muted-foreground print:text-gray-600">
                        {nights} malam menginap (Kamar {reservation.room.roomNumber})
                      </p>
                    </div>
                  </TableCell>
                  <TableCell className="text-center font-mono text-xs">
                    {nights} Malam
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {formatCurrency(Number(invoice.subtotal) / nights)}
                  </TableCell>
                  <TableCell className="pr-4 text-right font-mono text-xs font-semibold">
                    {formatCurrency(Number(invoice.subtotal))}
                  </TableCell>
                </TableRow>

                {/* Additional charges */}
                {reservation.additionalCharges &&
                  reservation.additionalCharges.length > 0 &&
                  reservation.additionalCharges.map((charge) => (
                    <TableRow key={charge.id}>
                      <TableCell className="pl-4 font-medium">
                        <div>
                          <span>{charge.description}</span>
                          <p className="text-[11px] text-muted-foreground print:text-gray-600">
                            Biaya tambahan tercatat
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="text-center font-mono text-xs">
                        {charge.quantity}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">
                        {formatCurrency(Number(charge.unitPrice))}
                      </TableCell>
                      <TableCell className="pr-4 text-right font-mono text-xs font-semibold">
                        {formatCurrency(Number(charge.totalPrice))}
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Totals Summary */}
        <div className="flex flex-col sm:flex-row justify-between gap-6 py-6 border-b print:border-b-2 print:border-gray-800">
          <div className="text-xs text-muted-foreground print:text-gray-600 space-y-1 sm:max-w-xs">
            <p className="font-semibold text-foreground print:text-black">Catatan Reservasi:</p>
            <p>{reservation.notes || "Tidak ada catatan khusus."}</p>
          </div>

          <div className="w-full sm:w-72 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground print:text-gray-600">Subtotal:</span>
              <span className="font-mono font-medium">
                {formatCurrency(Number(invoice.subtotal))}
              </span>
            </div>
            {Number(invoice.additionalCharges) > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground print:text-gray-600">Biaya Tambahan:</span>
                <span className="font-mono font-medium">
                  {formatCurrency(Number(invoice.additionalCharges))}
                </span>
              </div>
            )}
            {Number(invoice.discount) > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Diskon:</span>
                <span className="font-mono font-medium">
                  -{formatCurrency(Number(invoice.discount))}
                </span>
              </div>
            )}
            {Number(invoice.tax) > 0 && (
              <div className="flex justify-between">
                <span className="text-muted-foreground print:text-gray-600">Pajak:</span>
                <span className="font-mono font-medium">
                  {formatCurrency(Number(invoice.tax))}
                </span>
              </div>
            )}
            <div className="flex justify-between border-t pt-2 text-sm font-bold text-foreground print:text-black">
              <span>Total Tagihan:</span>
              <span className="font-mono">{formatCurrency(total)}</span>
            </div>
            <div className="flex justify-between text-emerald-600">
              <span>Total Dibayar:</span>
              <span className="font-mono font-semibold">
                {formatCurrency(paid)}
              </span>
            </div>
            <div className="flex justify-between border-t pt-2 text-sm font-bold">
              <span className={isSettled ? "text-emerald-600" : "text-amber-600"}>
                {isSettled ? "Status:" : "Sisa Tagihan:"}
              </span>
              <span
                className={`font-mono ${
                  isSettled ? "text-emerald-600" : "text-amber-600"
                }`}
              >
                {isSettled ? "LUNAS" : formatCurrency(remaining)}
              </span>
            </div>
          </div>
        </div>

        {/* Payments History Table */}
        <div className="space-y-4 py-6 border-b print:border-b-2 print:border-gray-800">
          <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground print:text-gray-600">
            Riwayat Transaksi Pembayaran
          </h4>
          {reservation.payments && reservation.payments.length > 0 ? (
            <div className="rounded-lg border print:border-gray-300 overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/50 print:bg-gray-100">
                  <TableRow>
                    <TableHead className="pl-4">Kode Pembayaran</TableHead>
                    <TableHead>Waktu Transaksi</TableHead>
                    <TableHead>Metode</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Nominal</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reservation.payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="pl-4 font-mono text-xs font-semibold">
                        {p.paymentCode}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground print:text-gray-700">
                        {formatDateTime(p.paymentDate)}
                      </TableCell>
                      <TableCell className="text-xs font-medium">
                        {p.paymentMethod}
                      </TableCell>
                      <TableCell>
                        {p.status === "SUCCESS" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                            <CheckCircle2 className="size-3.5" />
                            Sukses
                          </span>
                        ) : p.status === "PENDING" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600">
                            <Clock className="size-3.5" />
                            Pending
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-destructive">
                            Gagal
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="pr-4 text-right font-mono text-xs font-semibold">
                        {formatCurrency(Number(p.amount))}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground italic">
              Belum ada transaksi pembayaran yang tercatat.
            </p>
          )}
        </div>

        {/* Footer / Signature - Perfect for A4 Print */}
        <div className="grid grid-cols-2 gap-8 pt-10 text-center text-xs print:pt-8">
          <div className="space-y-16">
            <p className="text-muted-foreground print:text-gray-600">
              Tamu / Pelanggan
            </p>
            <div>
              <p className="font-semibold text-foreground print:text-black">
                ( {reservation.guest.fullName} )
              </p>
              <p className="text-[11px] text-muted-foreground print:text-gray-500">
                Tanda Tangan & Nama Terang
              </p>
            </div>
          </div>

          <div className="space-y-16">
            <p className="text-muted-foreground print:text-gray-600">
              Resepsionis / Manajemen Pohon Inn
            </p>
            <div>
              <p className="font-semibold text-foreground print:text-black">
                ( {reservation.creator?.name || "Staff Pohon Inn"} )
              </p>
              <p className="text-[11px] text-muted-foreground print:text-gray-500">
                Pohon Inn Hotel Batu
              </p>
            </div>
          </div>
        </div>

        {/* Print Footer Notice */}
        <div className="mt-8 border-t pt-4 text-center text-[10px] text-muted-foreground print:text-gray-500">
          <p>
            Terima kasih atas kunjungan dan kepercayaan Anda menginap di Pohon Inn Hotel Batu.
          </p>
          <p className="mt-0.5">
            Dokumen ini dicetak secara komputerisasi dan merupakan bukti transaksi yang sah.
          </p>
        </div>
      </div>
    </div>
  );
}
