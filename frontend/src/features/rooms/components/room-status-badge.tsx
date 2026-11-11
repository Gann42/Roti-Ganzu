import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { RoomStatus } from "@/types/room";

import { roomStatusOptions } from "../room-status";

export function RoomStatusBadge({
  status,
  className,
}: {
  status: RoomStatus;
  className?: string;
}) {
  const option = roomStatusOptions[status];

  return (
    <Badge
      variant="outline"
      className={cn("gap-1.5 font-medium", option.badgeClassName, className)}
    >
      <span
        className={cn("size-1.5 rounded-full", option.dotClassName)}
        aria-hidden="true"
      />
      {option.label}
    </Badge>
  );
}
