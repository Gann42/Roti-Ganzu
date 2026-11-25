"use client";

import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  Eye,
  Pencil,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDateOnly } from "@/lib/format";
import type { ReservationItem } from "@/types/reservation";
import { ReservationStatusBadge } from "./reservation-status-badge";

interface ReservationsTableProps {
  reservations: ReservationItem[];
  canManage: boolean;
  isAdmin: boolean;
  onEdit: (reservation: ReservationItem) => void;
  onStatusChange: (reservation: ReservationItem) => void;
  onDelete: (reservation: ReservationItem) => void;
}

export function ReservationsTable({
  reservations,
  canManage,
  isAdmin,
  onEdit,
  onStatusChange,
  onDelete,
}: ReservationsTableProps) {
  return (
    <>
      {/* Desktop Table View */}
      <div className="hidden rounded-xl border bg-card shadow-sm xl:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Kode</TableHead>
              <TableHead>Tamu</TableHead>
              <TableHead>Kamar</TableHead>
              <TableHead>Check-In — Out</TableHead>
              <TableHead className="text-center">Tamu</TableHead>
              <TableHead className="text-right">Total Biaya</TableHead>
              <TableHead className="text-right">Sisa Tagihan</TableHead>
              <TableHead className="text-center">Status</TableHead>
              <TableHead className="pr-5 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reservations.map((item) => {
              const isEditable =
                item.status !== "CHECKED_OUT" && item.status !== "CANCELLED";
              const canDelete = isAdmin && item.status === "PENDING";

              return (
                <TableRow key={item.id}>
                  <TableCell className="pl-5 font-mono text-xs font-semibold text-primary">
                    <Link
                      href={`/dashboard/reservations/${item.id}`}
                      className="hover:underline"
                    >
                      {item.reservationCode}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium text-foreground">
                        {item.guest.fullName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.guest.phone}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-semibold text-foreground">
                        Kamar {item.room.roomNumber}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.room.roomType.name} (Lt. {item.room.floor})
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col text-xs">
                      <span className="font-medium text-foreground">
                        {formatDateOnly(item.checkInDate)} —{" "}
                        {formatDateOnly(item.checkOutDate)}
                      </span>
                      <span className="text-muted-foreground">
                        {item.numberOfNights} malam
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-center text-sm">
                    {item.numberOfGuests} orang
                  </TableCell>
                  <TableCell className="text-right font-medium text-foreground">
                    {formatCurrency(item.totalAmount)}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {Number(item.remainingAmount) > 0 ? (
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        {formatCurrency(item.remainingAmount)}
                      </span>
                    ) : (
                      <span className="font-medium text-emerald-600 dark:text-emerald-400">
                        Lunas
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    <ReservationStatusBadge status={item.status} />
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="h-8 w-8 p-0"
                        title="Lihat Detail"
                      >
                        <Link href={`/dashboard/reservations/${item.id}`}>
                          <Eye className="size-4" />
                          <span className="sr-only">Detail</span>
                        </Link>
                      </Button>

                      {canManage && isEditable && (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => onStatusChange(item)}
                            title="Ubah Status / Batalkan"
                          >
                            <CheckCircle2 className="size-4 text-amber-600 dark:text-amber-400" />
                            <span className="sr-only">Status</span>
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => onEdit(item)}
                            title="Edit Reservasi"
                          >
                            <Pencil className="size-4 text-blue-600 dark:text-blue-400" />
                            <span className="sr-only">Edit</span>
                          </Button>
                        </>
                      )}

                      {canDelete && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={() => onDelete(item)}
                          title="Hapus Reservasi"
                        >
                          <Trash2 className="size-4" />
                          <span className="sr-only">Hapus</span>
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* Mobile & Tablet Card View */}
      <div className="flex flex-col gap-3 xl:hidden">
        {reservations.map((item) => {
          const isEditable =
            item.status !== "CHECKED_OUT" && item.status !== "CANCELLED";
          const canDelete = isAdmin && item.status === "PENDING";

          return (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2 border-b pb-3">
                <div className="flex flex-col">
                  <Link
                    href={`/dashboard/reservations/${item.id}`}
                    className="font-mono text-sm font-semibold text-primary hover:underline"
                  >
                    {item.reservationCode}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    Dibuat {formatDateOnly(item.createdAt)}
                  </span>
                </div>
                <ReservationStatusBadge status={item.status} />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-muted-foreground">Tamu:</span>
                  <div className="font-medium text-foreground">
                    {item.guest.fullName}
                  </div>
                  <div className="text-muted-foreground">{item.guest.phone}</div>
                </div>
                <div>
                  <span className="text-muted-foreground">Kamar:</span>
                  <div className="font-medium text-foreground">
                    Kamar {item.room.roomNumber} ({item.room.roomType.name})
                  </div>
                  <div className="text-muted-foreground">
                    {item.numberOfGuests} Tamu • Lt. {item.room.floor}
                  </div>
                </div>
              </div>

              <div className="rounded-lg bg-muted/40 p-2.5 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <CalendarDays className="size-3.5 text-muted-foreground" />
                  <span>
                    {formatDateOnly(item.checkInDate)} —{" "}
                    {formatDateOnly(item.checkOutDate)} ({item.numberOfNights}{" "}
                    malam)
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-border/50 pt-2">
                  <span className="text-muted-foreground">Total:</span>
                  <span className="font-semibold text-foreground">
                    {formatCurrency(item.totalAmount)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Sisa Tagihan:</span>
                  {Number(item.remainingAmount) > 0 ? (
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      {formatCurrency(item.remainingAmount)}
                    </span>
                  ) : (
                    <span className="font-medium text-emerald-600 dark:text-emerald-400">
                      Lunas
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-1 pt-1">
                <Button asChild variant="outline" size="sm" className="h-8 gap-1">
                  <Link href={`/dashboard/reservations/${item.id}`}>
                    <Eye className="size-3.5" />
                    <span>Detail</span>
                  </Link>
                </Button>

                {canManage && isEditable && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1"
                      onClick={() => onStatusChange(item)}
                    >
                      <CheckCircle2 className="size-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Status</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1"
                      onClick={() => onEdit(item)}
                    >
                      <Pencil className="size-3.5" />
                      <span>Edit</span>
                    </Button>
                  </>
                )}

                {canDelete && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => onDelete(item)}
                  >
                    <Trash2 className="size-3.5" />
                    <span className="sr-only">Hapus</span>
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
