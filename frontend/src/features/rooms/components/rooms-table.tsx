"use client";

import Link from "next/link";
import {
  CalendarDays,
  Eye,
  Pencil,
  RefreshCw,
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
import { formatCurrency } from "@/lib/format";
import type { Room } from "@/types/room";

import { RoomStatusBadge } from "./room-status-badge";

interface RoomsTableProps {
  rooms: Room[];
  isAdmin: boolean;
  onStatusChange: (room: Room) => void;
  onDelete: (room: Room) => void;
}

export function RoomsTable({
  rooms,
  isAdmin,
  onStatusChange,
  onDelete,
}: RoomsTableProps) {
  return (
    <>
      <div className="hidden rounded-xl border bg-card shadow-sm md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Kamar</TableHead>
              <TableHead>Tipe</TableHead>
              <TableHead>Lantai</TableHead>
              <TableHead>Kapasitas</TableHead>
              <TableHead>Harga / malam</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Reservasi</TableHead>
              <TableHead className="pr-5 text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rooms.map((room) => (
              <TableRow key={room.id}>
                <TableCell className="pl-5">
                  <div>
                    <p className="font-semibold">{room.roomNumber}</p>
                    <p className="max-w-44 truncate text-xs text-muted-foreground">
                      {room.description || "Tanpa deskripsi"}
                    </p>
                  </div>
                </TableCell>
                <TableCell>
                  <p className="font-medium">{room.roomType.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {room.roomType.size} m²
                  </p>
                </TableCell>
                <TableCell className="tabular-nums">{room.floor}</TableCell>
                <TableCell className="tabular-nums">
                  {room.roomType.capacity} tamu
                </TableCell>
                <TableCell className="tabular-nums">
                  {formatCurrency(room.roomType.price)}
                </TableCell>
                <TableCell>
                  <RoomStatusBadge status={room.status} />
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    {room._count.reservations}
                  </span>
                </TableCell>
                <TableCell className="pr-5 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/dashboard/rooms/${room.id}`}>
                        <Eye aria-hidden="true" />
                        Detail
                      </Link>
                    </Button>
                    {isAdmin ? (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          onClick={() => onStatusChange(room)}
                          title="Ubah status"
                          aria-label={`Ubah status kamar ${room.roomNumber}`}
                        >
                          <RefreshCw aria-hidden="true" />
                        </Button>
                        <Button
                          asChild
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          title="Edit kamar"
                        >
                          <Link
                            href={`/dashboard/rooms/${room.id}?edit=1`}
                            aria-label={`Edit kamar ${room.roomNumber}`}
                          >
                            <Pencil aria-hidden="true" />
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive hover:text-destructive"
                          onClick={() => onDelete(room)}
                          title="Hapus kamar"
                          aria-label={`Hapus kamar ${room.roomNumber}`}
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
        {rooms.map((room) => (
          <div
            key={room.id}
            className="rounded-xl border bg-card p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-base font-semibold">{room.roomNumber}</p>
                <p className="text-sm text-muted-foreground">
                  {room.roomType.name} · Lantai {room.floor}
                </p>
              </div>
              <RoomStatusBadge status={room.status} />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-xs">
              <div>
                <p className="text-muted-foreground">Kapasitas</p>
                <p className="font-medium">{room.roomType.capacity} tamu</p>
              </div>
              <div>
                <p className="text-muted-foreground">Harga / malam</p>
                <p className="font-medium tabular-nums">
                  {formatCurrency(room.roomType.price)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Luas</p>
                <p className="font-medium">{room.roomType.size} m²</p>
              </div>
              <div>
                <p className="text-muted-foreground">Riwayat reservasi</p>
                <p className="font-medium">{room._count.reservations}</p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              <Button asChild variant="outline" size="sm">
                <Link href={`/dashboard/rooms/${room.id}`}>
                  <Eye aria-hidden="true" />
                  Detail
                </Link>
              </Button>
              {isAdmin ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onStatusChange(room)}
                  >
                    <RefreshCw aria-hidden="true" />
                    Status
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/dashboard/rooms/${room.id}?edit=1`}>
                      <Pencil aria-hidden="true" />
                      Edit
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => onDelete(room)}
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
