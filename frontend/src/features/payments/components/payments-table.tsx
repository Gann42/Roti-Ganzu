"use client";

import Link from "next/link";
import { Ban, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDateTime } from "@/lib/format";
import type { PaymentItem } from "@/types/payment";
import { PaymentMethodBadge } from "./payment-method-badge";
import { PaymentStatusBadge } from "./payment-status-badge";

interface PaymentsTableProps {
  payments: PaymentItem[];
  isAdmin: boolean;
  onVoidClick: (payment: PaymentItem) => void;
  onDeleteClick: (payment: PaymentItem) => void;
}

export function PaymentsTable({
  payments,
  isAdmin,
  onVoidClick,
  onDeleteClick,
}: PaymentsTableProps) {
  return (
    <>
      {/* Desktop Table View */}
      <div className="hidden rounded-xl border bg-card shadow-sm lg:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Kode Pembayaran</TableHead>
              <TableHead>Reservasi & Tamu</TableHead>
              <TableHead>Metode & Jenis</TableHead>
              <TableHead>Waktu Pembayaran</TableHead>
              <TableHead className="text-right">Nominal</TableHead>
              <TableHead className="text-center">Status</TableHead>
              <TableHead>Petugas</TableHead>
              {isAdmin && <TableHead className="pr-5 text-right">Aksi</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((item) => {
              const canVoid = isAdmin && item.paymentStatus === "SUCCESS";
              const canDelete = isAdmin && item.paymentStatus !== "SUCCESS";

              return (
                <TableRow key={item.id}>
                  <TableCell className="pl-5 font-mono text-xs font-semibold text-primary">
                    {item.paymentCode}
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
                        {item.reservation.guest.fullName} (Kamar{" "}
                        {item.reservation.room.roomNumber})
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1 items-start">
                      <PaymentMethodBadge method={item.paymentMethod} />
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {item.paymentType === "DEPOSIT" ? "Deposit" : "Pelunasan"}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(item.paymentDate)}
                  </TableCell>
                  <TableCell className="text-right font-bold text-foreground">
                    {formatCurrency(item.amount)}
                  </TableCell>
                  <TableCell className="text-center">
                    <PaymentStatusBadge status={item.paymentStatus} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {item.creator.name}
                  </TableCell>
                  {isAdmin && (
                    <TableCell className="pr-5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {canVoid && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 gap-1 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/30"
                            onClick={() => onVoidClick(item)}
                            title="Batalkan (Void) Pembayaran"
                          >
                            <Ban className="size-3.5" />
                            <span>Void</span>
                          </Button>
                        )}

                        {canDelete && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => onDeleteClick(item)}
                            title="Hapus Pembayaran"
                          >
                            <Trash2 className="size-4" />
                            <span className="sr-only">Hapus</span>
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Mobile & Tablet Card View */}
      <div className="flex flex-col gap-3 lg:hidden">
        {payments.map((item) => {
          const canVoid = isAdmin && item.paymentStatus === "SUCCESS";
          const canDelete = isAdmin && item.paymentStatus !== "SUCCESS";

          return (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2 border-b pb-3">
                <div className="flex flex-col">
                  <span className="font-mono text-sm font-semibold text-primary">
                    {item.paymentCode}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(item.paymentDate)}
                  </span>
                </div>
                <PaymentStatusBadge status={item.paymentStatus} />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-muted-foreground">Reservasi:</span>
                  <Link
                    href={`/dashboard/reservations/${item.reservation.id}`}
                    className="block font-semibold text-foreground hover:underline"
                  >
                    {item.reservation.reservationCode}
                  </Link>
                  <span className="text-muted-foreground">
                    {item.reservation.guest.fullName}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground">Metode:</span>
                  <div className="mt-0.5">
                    <PaymentMethodBadge method={item.paymentMethod} />
                  </div>
                  <span className="text-[11px] text-muted-foreground">
                    {item.paymentType === "DEPOSIT" ? "Deposit" : "Pelunasan"}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-muted/40 p-2.5 text-xs">
                <span className="text-muted-foreground">Nominal:</span>
                <span className="text-sm font-bold text-foreground">
                  {formatCurrency(item.amount)}
                </span>
              </div>

              {item.notes && (
                <p className="text-[11px] italic text-muted-foreground">
                  Catatan: {item.notes}
                </p>
              )}

              {isAdmin && (canVoid || canDelete) && (
                <div className="flex items-center justify-end gap-2 border-t pt-2">
                  {canVoid && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      onClick={() => onVoidClick(item)}
                    >
                      <Ban className="size-3.5" />
                      <span>Void Pembayaran</span>
                    </Button>
                  )}

                  {canDelete && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-destructive hover:bg-destructive/10"
                      onClick={() => onDeleteClick(item)}
                    >
                      <Trash2 className="size-3.5" />
                      <span className="sr-only">Hapus</span>
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

