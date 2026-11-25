"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatNumber } from "@/lib/format";

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

interface GuestsPaginationProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  disabled?: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export function GuestsPagination({
  page,
  pageSize,
  total,
  totalPages,
  disabled,
  onPageChange,
  onPageSizeChange,
}: GuestsPaginationProps) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>
          Menampilkan {formatNumber(start)}–{formatNumber(end)} dari{" "}
          {formatNumber(total)} tamu
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor="guest-page-size"
          className="text-xs text-muted-foreground"
        >
          Baris
        </label>
        <Select
          id="guest-page-size"
          value={String(pageSize)}
          onChange={(event) => onPageSizeChange(Number(event.target.value))}
          disabled={disabled}
          className="h-8 w-20"
          aria-label="Jumlah tamu per halaman"
        >
          {PAGE_SIZE_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>

        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-8"
          onClick={() => onPageChange(page - 1)}
          disabled={disabled || page <= 1}
          aria-label="Halaman sebelumnya"
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <span className="min-w-24 text-center text-xs tabular-nums text-muted-foreground">
          Halaman {formatNumber(page)} / {formatNumber(totalPages)}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-8"
          onClick={() => onPageChange(page + 1)}
          disabled={disabled || page >= totalPages}
          aria-label="Halaman berikutnya"
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
