"use client";

import { RotateCcw, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

interface ReservationsFilterProps {
  search: string;
  status: string;
  startDate: string;
  endDate: string;
  disabled?: boolean;
  onSearchChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onReset: () => void;
}

const statusOptions: { value: string; label: string }[] = [
  { value: "", label: "Semua Status" },
  { value: "PENDING", label: "Menunggu (PENDING)" },
  { value: "CONFIRMED", label: "Terkonfirmasi (CONFIRMED)" },
  { value: "CHECKED_IN", label: "Check-In" },
  { value: "CHECKED_OUT", label: "Check-Out" },
  { value: "CANCELLED", label: "Dibatalkan (CANCELLED)" },
];

export function ReservationsFilter({
  search,
  status,
  startDate,
  endDate,
  disabled,
  onSearchChange,
  onStatusChange,
  onStartDateChange,
  onEndDateChange,
  onReset,
}: ReservationsFilterProps) {
  const hasActiveFilters = Boolean(
    search.trim() || status || startDate || endDate,
  );

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Cari kode, tamu, kamar..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            disabled={disabled}
            className="pl-9"
          />
        </div>

        {/* Status Filter */}
        <div>
          <Select
            value={status}
            onChange={(e) => onStatusChange(e.target.value)}
            disabled={disabled}
            aria-label="Filter status reservasi"
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        {/* Start Date */}
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-xs text-muted-foreground">Dari:</span>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            disabled={disabled}
            className="text-xs"
            aria-label="Filter tanggal mulai"
          />
        </div>

        {/* End Date & Reset */}
        <div className="flex items-center gap-2">
          <span className="shrink-0 text-xs text-muted-foreground">Sampai:</span>
          <Input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            disabled={disabled}
            className="text-xs"
            aria-label="Filter tanggal akhir"
          />

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
              disabled={disabled}
              className="h-9 shrink-0 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              title="Reset Filter"
            >
              <RotateCcw className="size-3.5" />
              <span className="hidden xl:inline">Reset</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
