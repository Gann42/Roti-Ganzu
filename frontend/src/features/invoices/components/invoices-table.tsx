"use client";

import Link from "next/link";
import { Eye, FileText, Printer } from "lucide-react";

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
import { formatCurrency, formatDate } from "@/lib/format";
import type { InvoiceSummaryItem } from "@/types/invoice";

interface InvoicesTableProps {
  invoices: InvoiceSummaryItem[];
}

export function InvoicesTable({ invoices }: InvoicesTableProps) {
  return (
    <>
      {/* Desktop Table View */}
      <div className="hidden rounded-xl border bg-card shadow-sm lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">No. Invoice</TableHead>
              <TableHead>Tanggal</TableHead>
              <TableHead>Reservasi & Tamu</TableHead>
              <TableHead>Kamar</TableHead>
              <TableHead className="text-right">Total Tagihan</TableHead>
              <TableHead className="text-center">Status Pembayaran</TableHead>
              <TableHead className="pr-5 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.map((item) => {
              const remaining = Number(item.reservation.remainingAmount);
              const isSettled = remaining <= 0;

              return (
                <TableRow key={item.id}>
                  <TableCell className="pl-5 font-mono text-xs font-bold text-primary">
                    <div className="flex items-center gap-1.5">
                      <FileText className="size-3.5 text-muted-foreground" />
                      {item.invoiceNumber}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDate(item.invoiceDate)}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <Link
                        href={`/dashboard/reservations/${item.reservation.id}`}
                        className="font-semibold text-foreground hover:underline"
                      >
                        {item.reservation.reservationCode}
                      </Link>
                      <span className="text-xs text-muted-foreground">
                        {item.reservation.guest.fullName}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium text-foreground">
                        Kamar {item.reservation.room.roomNumber}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.reservation.room.roomType.name}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm font-semibold">
                    {formatCurrency(Number(item.totalAmount))}
                  </TableCell>
                  <TableCell className="text-center">
                    {isSettled ? (
                      <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700">
                        Lunas
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-amber-800 bg-amber-100 hover:bg-amber-200">
                        Sisa {formatCurrency(remaining)}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-xs"
                    >
                      <Link href={`/dashboard/invoices/${item.id}`}>
                        <Eye className="size-3.5" />
                        Detail & Cetak
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Mobile Card View */}
      <div className="flex flex-col gap-3 lg:hidden">
        {invoices.map((item) => {
          const remaining = Number(item.reservation.remainingAmount);
          const isSettled = remaining <= 0;

          return (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2 border-b pb-3">
                <div className="flex flex-col">
                  <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-primary">
                    <FileText className="size-3.5" />
                    {item.invoiceNumber}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatDate(item.invoiceDate)}
                  </span>
                </div>
                {isSettled ? (
                  <Badge variant="default" className="bg-emerald-600 hover:bg-emerald-700">
                    Lunas
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-amber-800 bg-amber-100">
                    Sisa {formatCurrency(remaining)}
                  </Badge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-muted-foreground">Reservasi & Tamu:</span>
                  <p className="font-semibold text-foreground">
                    {item.reservation.reservationCode}
                  </p>
                  <p className="text-muted-foreground">
                    {item.reservation.guest.fullName}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Kamar:</span>
                  <p className="font-medium text-foreground">
                    Kamar {item.reservation.room.roomNumber}
                  </p>
                  <p className="text-muted-foreground">
                    {item.reservation.room.roomType.name}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t pt-2">
                <div className="flex flex-col">
                  <span className="text-[11px] text-muted-foreground">
                    Total Tagihan
                  </span>
                  <span className="font-mono text-sm font-bold text-foreground">
                    {formatCurrency(Number(item.totalAmount))}
                  </span>
                </div>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                >
                  <Link href={`/dashboard/invoices/${item.id}`}>
                    <Printer className="size-3.5" />
                    Lihat & Cetak
                  </Link>
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

