import * as React from "react";

import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "relative animate-pulse overflow-hidden rounded-lg bg-muted",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
