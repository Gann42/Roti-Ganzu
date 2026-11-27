"use client";

import { useState } from "react";
import {
  CakeSlice,
  CircleDot,
  Coffee,
  Cookie,
  Croissant,
  UtensilsCrossed,
  Wheat,
} from "lucide-react";

import { resolveAssetUrl } from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface ProductImageProps {
  imageUrl?: string | null;
  name: string;
  categoryName?: string | null;
  variant?: "card" | "thumb";
  className?: string;
}

function CategoryFallbackIcon({
  categoryName,
  className,
}: {
  categoryName?: string | null;
  className?: string;
}) {
  const key = (categoryName ?? "").toLowerCase();

  if (key.includes("bread") || key.includes("roti")) {
    return <Wheat className={className} aria-hidden="true" />;
  }
  if (key.includes("cake") || key.includes("tart") || key.includes("brownies")) {
    return <CakeSlice className={className} aria-hidden="true" />;
  }
  if (key.includes("pastry") || key.includes("croissant")) {
    return <Croissant className={className} aria-hidden="true" />;
  }
  if (key.includes("cookie")) {
    return <Cookie className={className} aria-hidden="true" />;
  }
  if (key.includes("donut") || key.includes("donat")) {
    return <CircleDot className={className} aria-hidden="true" />;
  }
  if (key.includes("drink") || key.includes("minum") || key.includes("kopi")) {
    return <Coffee className={className} aria-hidden="true" />;
  }

  return <UtensilsCrossed className={className} aria-hidden="true" />;
}

export function ProductImage({
  imageUrl,
  name,
  categoryName,
  variant = "card",
  className,
}: ProductImageProps) {
  const src = resolveAssetUrl(imageUrl);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const canShowImage = Boolean(src && failedSrc !== src);

  if (canShowImage && src) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={name}
        onError={() => setFailedSrc(src)}
        className={cn("size-full object-cover", className)}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex size-full items-center justify-center bg-[#f0e7da]",
        className,
      )}
      aria-label={`Foto ${name} belum tersedia`}
    >
      <CategoryFallbackIcon
        categoryName={categoryName}
        className={cn(
          "text-[#947761]/70",
          variant === "thumb" ? "size-4" : "size-7",
        )}
      />
    </div>
  );
}
