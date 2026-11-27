import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
  tone?: "neutral" | "success" | "warning";
}

const toneStyles = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-[#9a6a22]",
} as const;

/**
 * Empty state konsisten dengan icon sederhana (tanpa emoji/ilustrasi dekoratif).
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact = false,
  tone = "neutral",
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/25 px-5 text-center",
        compact ? "py-7" : "py-12",
        className,
      )}
    >
      <span
        className={cn(
          "flex items-center justify-center rounded-lg",
          compact ? "size-9" : "size-11",
          toneStyles[tone],
        )}
      >
        <Icon className={compact ? "size-4" : "size-5"} aria-hidden="true" />
      </span>
      <p className="mt-3 text-[13px] font-semibold text-foreground">{title}</p>
      {description ? (
        <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
