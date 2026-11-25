"use client";

import Link from "next/link";
import {
  CalendarDays,
  Eye,
  IdCard,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Trash2,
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
import { formatDateOnly } from "@/lib/format";
import type { GuestWithCount } from "@/types/guest";

interface GuestsTableProps {
  guests: GuestWithCount[];
  canManage: boolean;
  onEdit: (guest: GuestWithCount) => void;
  onDelete: (guest: GuestWithCount) => void;
}

function ReservationBadge({ count }: { count: number }) {
  if (count === 0) {
    return (
      <Badge variant="outline" className="font-normal text-muted-foreground">
        Belum ada
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="border-amber-500/30 bg-amber-500/10 font-normal text-amber-700 dark:text-amber-300"
    >
      {count} reservasi
    </Badge>
  );
}

export function GuestsTable({
  guests,
  canManage,
  onEdit,
  onDelete,
}: GuestsTableProps) {
  return (
    <>
      <div className="hidden rounded-xl border bg-card shadow-sm md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Tamu</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Telepon</TableHead>
              <TableHead>Identitas</TableHead>
              <TableHead>Alamat</TableHead>
              <TableHead>Dibuat</TableHead>
              <TableHead>Reservasi</TableHead>
              <TableHead className="pr-5 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {guests.map((guest) => (
              <TableRow key={guest.id}>
                <TableCell className="pl-5">
                  <Link
                    href={`/dashboard/guests/${guest.id}`}
                    className="block max-w-52 truncate font-medium hover:underline"
                    title={guest.fullName}
                  >
                    {guest.fullName}
                  </Link>
                </TableCell>
                <TableCell>
                  {guest.email ? (
                    <a
                      href={`mailto:${guest.email}`}
                      className="inline-flex max-w-52 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground hover:underline"
                      title={guest.email}
                    >
                      <Mail
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{guest.email}</span>
                    </a>
                  ) : (
                    <span className="text-xs text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell>
                  <a
                    href={`tel:${guest.phone}`}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm hover:underline"
                  >
                    <Phone
                      className="size-3.5 text-muted-foreground"
                      aria-hidden="true"
                    />
                    {guest.phone}
                  </a>
                </TableCell>
                <TableCell>
                  {guest.identityNumber ? (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm tabular-nums">
                      <IdCard
                        className="size-3.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                      {guest.identityNumber}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell>
                  {guest.address ? (
                    <span
                      className="block max-w-56 truncate text-sm text-muted-foreground"
                      title={guest.address}
                    >
                      {guest.address}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">-</span>
                  )}
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
                    <CalendarDays
                      className="size-3.5"
                      aria-hidden="true"
                    />
                    {formatDateOnly(guest.createdAt)}
                  </span>
                </TableCell>
                <TableCell>
                  <ReservationBadge count={guest._count.reservations} />
                </TableCell>
                <TableCell className="pr-5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      asChild
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      title="Lihat detail"
                    >
                      <Link
                        href={`/dashboard/guests/${guest.id}`}
                        aria-label={`Lihat detail tamu ${guest.fullName}`}
                      >
                        <Eye aria-hidden="true" />
                      </Link>
                    </Button>
                    {canManage ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={() => onEdit(guest)}
                          title="Edit tamu"
                          aria-label={`Edit tamu ${guest.fullName}`}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive hover:text-destructive"
                          onClick={() => onDelete(guest)}
                          title={
                            guest._count.reservations > 0
                              ? "Tamu dengan reservasi tidak dapat dihapus"
                              : "Hapus tamu"
                          }
                          aria-label={`Hapus tamu ${guest.fullName}`}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="grid gap-3 md:hidden">
        {guests.map((guest) => (
          <div
            key={guest.id}
            className="rounded-xl border bg-card p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  href={`/dashboard/guests/${guest.id}`}
                  className="block truncate font-semibold hover:underline"
                >
                  {guest.fullName}
                </Link>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  Dibuat {formatDateOnly(guest.createdAt)}
                </p>
              </div>
              <ReservationBadge count={guest._count.reservations} />
            </div>

            <div className="mt-3 space-y-1.5 rounded-lg bg-muted/40 p-3 text-xs">
              <p className="flex items-center gap-2">
                <Mail
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                {guest.email ? (
                  <a href={`mailto:${guest.email}`} className="truncate hover:underline">
                    {guest.email}
                  </a>
                ) : (
                  <span className="text-muted-foreground">Email belum diisi</span>
                )}
              </p>
              <p className="flex items-center gap-2">
                <Phone
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <a href={`tel:${guest.phone}`} className="hover:underline">
                  {guest.phone}
                </a>
              </p>
              <p className="flex items-center gap-2">
                <IdCard
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {guest.identityNumber || "Identitas belum diisi"}
                </span>
              </p>
              <p className="flex items-start gap-2">
                <MapPin
                  className="mt-0.5 size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="line-clamp-2">
                  {guest.address || "Alamat belum diisi"}
                </span>
              </p>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <Button asChild variant="outline" size="sm">
                <Link
                  href={`/dashboard/guests/${guest.id}`}
                  aria-label={`Lihat detail tamu ${guest.fullName}`}
                >
                  <Eye aria-hidden="true" />
                  Detail
                </Link>
              </Button>
              {canManage ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onEdit(guest)}
                  >
                    <Pencil aria-hidden="true" />
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => onDelete(guest)}
                  >
                    <Trash2 aria-hidden="true" />
                    Hapus
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
