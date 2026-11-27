import * as React from "react";

import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex min-h-20 w-full rounded-lg border border-input bg-card px-3 py-2.5 text-sm text-foreground shadow-[0_1px_1px_rgba(41,34,30,0.02)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground/80 disabled:cursor-not-allowed disabled:opacity-70",
        "focus-visible:border-primary/60 focus-visible:ring-[3px] focus-visible:ring-primary/12",
        "aria-invalid:border-destructive aria-invalid:ring-destructive/15",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
