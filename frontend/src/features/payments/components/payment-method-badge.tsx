import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { PaymentMethod } from "@/types/payment";

interface PaymentMethodBadgeProps {
  method: PaymentMethod;
  className?: string;
}

const methodConfig: Record<
  PaymentMethod,
  { label: string; className: string }
> = {
  CASH: {
    label: "Tunai (Cash)",
    className: "border-emerald-600/30 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  },
  TRANSFER: {
    label: "Transfer Bank",
    className: "border-blue-600/30 bg-blue-600/10 text-blue-800 dark:text-blue-300",
  },
  QRIS: {
    label: "QRIS",
    className: "border-purple-600/30 bg-purple-600/10 text-purple-800 dark:text-purple-300",
  },
};

export function PaymentMethodBadge({
  method,
  className,
}: PaymentMethodBadgeProps) {
  const config = methodConfig[method] ?? {
    label: method,
    className: "border-border text-muted-foreground",
  };

  return (
    <Badge
      variant="outline"
      className={cn("font-medium", config.className, className)}
    >
      {config.label}
    </Badge>
  );
}

