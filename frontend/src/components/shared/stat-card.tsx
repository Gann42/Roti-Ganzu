import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type StatTone = "brand" | "success" | "warning" | "danger" | "neutral";

const toneStyles: Record<StatTone, { icon: string; value: string }> = {
  brand: {
    icon: "bg-primary/[0.08] text-primary",
    value: "text-foreground",
  },
  success: {
    icon: "bg-success/10 text-success",
    value: "text-foreground",
  },
  warning: {
    icon: "bg-warning/12 text-[#96651f]",
    value: "text-foreground",
  },
  danger: {
    icon: "bg-danger/10 text-danger",
    value: "text-foreground",
  },
  neutral: {
    icon: "bg-muted text-muted-foreground",
    value: "text-foreground",
  },
};

interface StatCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: LucideIcon;
  tone?: StatTone;
  className?: string;
  badge?: ReactNode;
}

/**
 * KPI card kompak dengan angka sebagai fokus utama.
 * Tinggi konsisten di seluruh dashboard dan halaman modul.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "brand",
  className,
  badge,
}: StatCardProps) {
  const styles = toneStyles[tone];

  return (
    <div
      className={cn(
        "flex min-h-[100px] flex-col justify-between rounded-xl border border-border bg-card p-3.5 shadow-[var(--shadow-card)] sm:min-h-[108px] sm:p-4",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2.5">
        <p className="pt-0.5 text-[11px] font-medium leading-4 text-muted-foreground sm:text-xs">
          {label}
        </p>
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-md sm:size-8",
            styles.icon,
          )}
        >
          <Icon className="size-3.5 sm:size-4" aria-hidden="true" />
        </span>
      </div>

      <div className="mt-2">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <p
            className={cn(
              "text-lg font-semibold leading-none tracking-[-0.02em] tabular-nums sm:text-[22px]",
              styles.value,
            )}
          >
            {value}
          </p>
          {badge}
        </div>
        {hint ? (
          <p className="mt-1.5 text-[11px] leading-4 text-muted-foreground tabular-nums">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}
