import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SectionCardProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  headerClassName?: string;
}

/**
 * Panel seksi dengan header ringkas dan area konten yang konsisten.
 * Dipakai untuk chart, daftar stok, produk terlaris, dan tabel ringkasan.
 */
export function SectionCard({
  title,
  description,
  icon: Icon,
  action,
  children,
  className,
  contentClassName,
  headerClassName,
}: SectionCardProps) {
  return (
    <Card className={cn("flex flex-col gap-0 overflow-hidden py-0", className)}>
      <div
        className={cn(
          "flex items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5 sm:py-4",
          headerClassName,
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          {Icon ? (
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/[0.07] text-primary">
              <Icon className="size-3.5" aria-hidden="true" />
            </span>
          ) : null}
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold leading-5 tracking-tight text-foreground">
              {title}
            </h3>
            {description ? (
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className={cn("flex-1 p-4 sm:p-5", contentClassName)}>{children}</div>
    </Card>
  );
}
