"use client";

import {
  CalendarDays,
  LoaderCircle,
  LogOut,
  Receipt,
  Users,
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
import { ReservationStatusBadge } from "@/features/reservations";
import { formatCurrency, formatDateOnly } from "@/lib/format";
import type { CheckInOutReservation } from "@/types/check-in-out";

import { PaymentSettlementBadge } from "./payment-settlement-badge";

interface CheckOutTableProps {
  reservations: CheckInOutReservation[];
  processingId?: string | null;
  onDetail: (reservation: CheckInOutReservation) => void;
  onProcess: (reservation: CheckInOutReservation) => void;
}

function additionalChargesTotal(reservation: CheckInOutReservation) {
  return reservation.additionalCharges.reduce(
    (total, charge) => total + Number(charge.totalPrice),
    0,
  );
}

export function CheckOutTable({
  reservations,
  processingId,
  onDetail,
  onProcess,
}: CheckOutTableProps) {
  return (
    <>
      <div className="hidden rounded-xl border bg-card shadow-sm xl:block">
        <Table className="[&_td]:px-2 [&_th]:px-2">
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Kode</TableHead>
              <TableHead>Tamu</TableHead>
              <TableHead>Kamar</TableHead>
              <TableHead>Jadwal Menginap</TableHead>
              <TableHead>Tagihan & Biaya</TableHead>
              <TableHead className="pr-5 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reservations.map((item) => {
              const processing = processingId === item.id;
              const chargesTotal = additionalChargesTotal(item);

              return (
                <TableRow key={item.id}>
                  <TableCell className="pl-5 align-top">
                    <div className="flex flex-col items-start gap-1">
                      <span className="font-mono text-xs font-semibold text-primary">
                        {item.reservationCode}
                      </span>
                      <ReservationStatusBadge status={item.status} />
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="flex flex-col">
                      <span className="block max-w-[9.5rem] truncate font-medium text-foreground">
                        {item.guest.fullName}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {item.guest.phone}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="flex flex-col">
                      <span className="font-semibold text-foreground">
                        Kamar {item.room.roomNumber}
                      </span>
                      <span className="block max-w-[9rem] truncate text-xs text-muted-foreground">
                        {item.room.roomType.name} · Lt. {item.room.floor}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="flex flex-col text-xs">
                      <span className="font-medium text-foreground">
                        {formatDateOnly(item.checkInDate)} —{" "}
                        {formatDateOnly(item.checkOutDate)}
                      </span>
                      <span className="text-muted-foreground">
                        {item.numberOfNights} malam · {item.numberOfGuests} tamu
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="flex flex-col gap-1">
                      <span className="text-sm font-semibold text-foreground">
                        {formatCurrency(item.totalAmount)}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Dibayar {formatCurrency(item.paidAmount)}
                      </span>
                      <PaymentSettlementBadge
                        remainingAmount={item.remainingAmount}
                        className="w-fit text-[10px]"
                      />
                      <span className="text-[11px] text-muted-foreground">
                        +{item.additionalCharges.length} biaya ·{" "}
                        {formatCurrency(chargesTotal)}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="pr-5 text-right align-top">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onDetail(item)}
                        title="Detail tagihan"
                        aria-label="Detail tagihan"
                        className="h-8 gap-1"
                      >
                        <Receipt className="size-3.5" aria-hidden="true" />
                        Rincian
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => onProcess(item)}
                        disabled={processingId !== null}
                        className="h-8 gap-1"
                      >
                        {processing ? (
                          <LoaderCircle
                            className="size-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <LogOut className="size-3.5" aria-hidden="true" />
                        )}
                        Check-Out
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div className="flex flex-col gap-3 xl:hidden">
        {reservations.map((item) => {
          const processing = processingId === item.id;
          const chargesTotal = additionalChargesTotal(item);

          return (
            <div
              key={item.id}
              className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3">
                <div className="min-w-0">
                  <p className="break-all font-mono text-sm font-semibold text-primary">
                    {item.reservationCode}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {item.guest.fullName}
                  </p>
                </div>
                <ReservationStatusBadge status={item.status} />
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                <div className="min-w-0">
                  <span className="text-muted-foreground">Kamar</span>
                  <p className="truncate font-semibold text-foreground">
                    Kamar {item.room.roomNumber} · {item.room.roomType.name}
                  </p>
                  <p className="text-muted-foreground">
                    Lantai {item.room.floor}
                  </p>
                </div>
                <div className="min-w-0">
                  <span className="text-muted-foreground">Tamu</span>
                  <p className="truncate font-semibold text-foreground">
                    {item.guest.fullName}
                  </p>
                  <p className="flex items-center gap-1 text-muted-foreground">
                    <Users className="size-3" aria-hidden="true" />
                    {item.numberOfGuests} tamu · {item.guest.phone}
                  </p>
                </div>
              </div>

              <div className="rounded-lg bg-muted/40 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-medium text-foreground">
                  <CalendarDays
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  {formatDateOnly(item.checkInDate)} —{" "}
                  {formatDateOnly(item.checkOutDate)}
                  <span className="font-normal text-muted-foreground">
                    ({item.numberOfNights} malam)
                  </span>
                </p>

                <div className="mt-2 space-y-1.5 border-t border-border/50 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Total tagihan</span>
                    <span className="font-semibold text-foreground">
                      {formatCurrency(item.totalAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      Sudah dibayar
                    </span>
                    <span className="text-foreground">
                      {formatCurrency(item.paidAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      Pembayaran
                    </span>
                    <PaymentSettlementBadge
                      remainingAmount={item.remainingAmount}
                      className="text-[10px]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      Biaya tambahan
                    </span>
                    <span className="text-foreground">
                      {item.additionalCharges.length} item ·{" "}
                      {formatCurrency(chargesTotal)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onDetail(item)}
                  className="h-8 gap-1"
                >
                  <Receipt className="size-3.5" aria-hidden="true" />
                  Detail Tagihan
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => onProcess(item)}
                  disabled={processingId !== null}
                  className="h-8 gap-1"
                >
                  {processing ? (
                    <LoaderCircle
                      className="size-3.5 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <LogOut className="size-3.5" aria-hidden="true" />
                  )}
                  Proses Check-Out
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
