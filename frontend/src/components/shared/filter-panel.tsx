import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface FilterPanelProps {
  children: ReactNode;
  className?: string;
}

/**
 * Panel filter standar dengan border tipis dan shadow halus.
 */
export function FilterPanel({ children, className }: FilterPanelProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {children}
    </div>
  );
}
