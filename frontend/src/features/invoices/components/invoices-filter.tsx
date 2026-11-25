"use client";

import { RotateCcw, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface InvoicesFilterProps {
  search: string;
  startDate: string;
  endDate: string;
  disabled?: boolean;
  onSearchChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onReset: () => void;
}

export function InvoicesFilter({
  search,
  startDate,
  endDate,
  disabled,
  onSearchChange,
  onStartDateChange,
  onEndDateChange,
  onReset,
}: InvoicesFilterProps) {
  const hasActiveFilters = Boolean(search.trim() || startDate || endDate);

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Cari no. invoice, reservasi, nama tamu..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            disabled={disabled}
            className="pl-9"
          />
        </div>

        {/* Start Date */}
        <div>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            disabled={disabled}
            aria-label="Tanggal invoice mulai"
            title="Dari Tanggal Invoice"
          />
        </div>

        {/* End Date */}
        <div>
          <Input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            disabled={disabled}
            aria-label="Tanggal invoice akhir"
            title="Sampai Tanggal Invoice"
          />
        </div>
      </div>

      {hasActiveFilters && (
        <div className="flex items-center justify-end pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            disabled={disabled}
            className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="size-3.5" />
            Reset Filter
          </Button>
        </div>
      )}
    </div>
  );
}

