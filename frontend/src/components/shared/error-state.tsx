"use client";

import { CircleAlert, RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

/**
 * Error state operasional: pesan jelas + aksi pemulihan.
 */
export function ErrorState({
  title = "Data gagal dimuat",
  description,
  onRetry,
  retryLabel = "Coba Lagi",
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-danger/25 bg-danger/[0.06] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-danger/10 text-danger">
          <CircleAlert className="size-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-[13px] font-semibold text-[#8f352c]">{title}</p>
          <p className="mt-0.5 text-xs leading-5 text-[#8f352c]/80">
            {description}
          </p>
        </div>
      </div>
      {onRetry ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-fit shrink-0 border-danger/25 bg-card text-[#8f352c] hover:bg-danger/5 hover:text-[#8f352c]"
          onClick={onRetry}
        >
          <RotateCw aria-hidden="true" />
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
