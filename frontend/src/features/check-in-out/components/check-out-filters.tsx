"use client";

import { RotateCcw, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface CheckOutFiltersProps {
  search: string;
  date: string;
  disabled?: boolean;
  onSearchChange: (value: string) => void;
  onDateChange: (value: string) => void;
  onReset: () => void;
}

export function CheckOutFilters({
  search,
  date,
  disabled,
  onSearchChange,
  onDateChange,
  onReset,
}: CheckOutFiltersProps) {
  const hasActiveFilters = Boolean(search.trim() || date);

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto]">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Cari kode reservasi, nama tamu, atau nomor kamar..."
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            disabled={disabled}
            className="pl-9"
            aria-label="Cari tamu yang sedang menginap"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="shrink-0 text-xs text-muted-foreground">
            Check-out:
          </span>
          <Input
            type="date"
            value={date}
            onChange={(event) => onDateChange(event.target.value)}
            disabled={disabled}
            className="min-w-0 text-xs"
            aria-label="Filter tanggal check-out"
          />
        </div>

        <div className="flex items-center justify-end sm:justify-start">
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
              disabled={disabled}
              className="h-9 gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              title="Reset filter"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
