"use client";

import { RotateCcw, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

interface PaymentsFilterProps {
  search: string;
  paymentMethod: string;
  paymentType: string;
  paymentStatus: string;
  startDate: string;
  endDate: string;
  disabled?: boolean;
  onSearchChange: (value: string) => void;
  onMethodChange: (value: string) => void;
  onTypeChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onReset: () => void;
}

export function PaymentsFilter({
  search,
  paymentMethod,
  paymentType,
  paymentStatus,
  startDate,
  endDate,
  disabled,
  onSearchChange,
  onMethodChange,
  onTypeChange,
  onStatusChange,
  onStartDateChange,
  onEndDateChange,
  onReset,
}: PaymentsFilterProps) {
  const hasActiveFilters = Boolean(
    search.trim() ||
      paymentMethod ||
      paymentType ||
      paymentStatus ||
      startDate ||
      endDate,
  );

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Cari kode bayar, reservasi, tamu..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            disabled={disabled}
            className="pl-9"
          />
        </div>

        {/* Method & Type Filter */}
        <div className="grid grid-cols-2 gap-2">
          <Select
            value={paymentMethod}
            onChange={(e) => onMethodChange(e.target.value)}
            disabled={disabled}
            aria-label="Filter metode pembayaran"
          >
            <option value="">Semua Metode</option>
            <option value="CASH">CASH (Tunai)</option>
            <option value="TRANSFER">Transfer</option>
            <option value="QRIS">QRIS</option>
          </Select>

          <Select
            value={paymentType}
            onChange={(e) => onTypeChange(e.target.value)}
            disabled={disabled}
            aria-label="Filter jenis pembayaran"
          >
            <option value="">Semua Jenis</option>
            <option value="DEPOSIT">Deposit</option>
            <option value="SETTLEMENT">Pelunasan</option>
          </Select>
        </div>

        {/* Status Filter */}
        <div>
          <Select
            value={paymentStatus}
            onChange={(e) => onStatusChange(e.target.value)}
            disabled={disabled}
            aria-label="Filter status pembayaran"
          >
            <option value="">Semua Status</option>
            <option value="SUCCESS">Berhasil (SUCCESS)</option>
            <option value="PENDING">Menunggu (PENDING)</option>
            <option value="FAILED">Gagal / Void (FAILED)</option>
          </Select>
        </div>

        {/* Date Filter & Reset */}
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            disabled={disabled}
            className="text-xs"
            aria-label="Tanggal mulai"
          />
          <span className="text-muted-foreground">-</span>
          <Input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            disabled={disabled}
            className="text-xs"
            aria-label="Tanggal akhir"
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
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

