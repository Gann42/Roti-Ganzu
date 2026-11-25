import { CircleCheck, CircleDollarSign } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PaymentSettlementBadgeProps {
  remainingAmount: string | number;
  className?: string;
}

export function PaymentSettlementBadge({
  remainingAmount,
  className,
}: PaymentSettlementBadgeProps) {
  const remaining = Number(remainingAmount);

  if (remaining <= 0) {
    return (
      <Badge
        variant="outline"
        className={cn(
          "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
          className,
        )}
      >
        <CircleCheck aria-hidden="true" />
        Lunas
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
        className,
      )}
    >
      <CircleDollarSign aria-hidden="true" />
      Sisa {formatCurrency(remaining)}
    </Badge>
  );
}
