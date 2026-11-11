"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { RoomStatus, RoomTypeWithCount } from "@/types/room";

import { ROOM_STATUS_VALUES, roomStatusOptions } from "../room-status";

interface RoomsFiltersProps {
  q: string;
  onQChange: (value: string) => void;
  roomTypeId: string;
  onRoomTypeIdChange: (value: string) => void;
  floor: string;
  onFloorChange: (value: string) => void;
  status: RoomStatus | "";
  onStatusChange: (value: RoomStatus | "") => void;
  roomTypes: RoomTypeWithCount[];
  floors: number[];
  onReset: () => void;
}

export function RoomsFilters({
  q,
  onQChange,
  roomTypeId,
  onRoomTypeIdChange,
  floor,
  onFloorChange,
  status,
  onStatusChange,
  roomTypes,
  floors,
  onReset,
}: RoomsFiltersProps) {
  const hasFilters = Boolean(q || roomTypeId || floor || status);

  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2 text-sm font-medium">
        <SlidersHorizontal className="size-4 text-muted-foreground" aria-hidden="true" />
        Filter Kamar
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto]">
        <div className="space-y-1.5">
          <Label htmlFor="room-search" className="text-xs text-muted-foreground">
            Cari
          </Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="room-search"
              value={q}
              onChange={(event) => onQChange(event.target.value)}
              placeholder="Nomor kamar, tipe, atau deskripsi..."
              className="pl-9"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="filter-type" className="text-xs text-muted-foreground">
            Tipe kamar
          </Label>
          <Select
            id="filter-type"
            value={roomTypeId}
            onChange={(event) => onRoomTypeIdChange(event.target.value)}
          >
            <option value="">Semua tipe</option>
            {roomTypes.map((roomType) => (
              <option key={roomType.id} value={roomType.id}>
                {roomType.name}
                {!roomType.isActive ? " (nonaktif)" : ""}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="filter-floor" className="text-xs text-muted-foreground">
            Lantai
          </Label>
          <Select
            id="filter-floor"
            value={floor}
            onChange={(event) => onFloorChange(event.target.value)}
          >
            <option value="">Semua lantai</option>
            {floors.map((floorNumber) => (
              <option key={floorNumber} value={String(floorNumber)}>
                Lantai {floorNumber}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="filter-status" className="text-xs text-muted-foreground">
            Status
          </Label>
          <Select
            id="filter-status"
            value={status}
            onChange={(event) =>
              onStatusChange(event.target.value as RoomStatus | "")
            }
          >
            <option value="">Semua status</option>
            {ROOM_STATUS_VALUES.map((value) => (
              <option key={value} value={value}>
                {roomStatusOptions[value].label}
              </option>
            ))}
          </Select>
        </div>

        <div className="flex items-end">
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={onReset}
            disabled={!hasFilters}
          >
            <X aria-hidden="true" />
            Reset
          </Button>
        </div>
      </div>
    </div>
  );
}
