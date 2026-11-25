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

interface CategoryVisual {
  icon: typeof Croissant;
  bgClass: string;
  iconClass: string;
  badgeText: string;
}

function resolveCategoryVisual(categoryName?: string | null): CategoryVisual {
  const key = (categoryName ?? "").toLowerCase();

  if (key.includes("bread") || key.includes("roti")) {
    return {
      icon: Wheat,
      bgClass: "bg-gradient-to-br from-[#F7EEDD] to-[#EBD8B8]",
      iconClass: "text-[#7A4B22]",
      badgeText: "Bread",
    };
  }
  if (key.includes("cake") || key.includes("tart") || key.includes("brownies")) {
    return {
      icon: CakeSlice,
      bgClass: "bg-gradient-to-br from-[#F6E8E2] to-[#E8CFC4]",
      iconClass: "text-[#6D3A2B]",
      badgeText: "Cake",
    };
  }
  if (key.includes("pastry") || key.includes("croissant")) {
    return {
      icon: Croissant,
      bgClass: "bg-gradient-to-br from-[#FAF0DB] to-[#EED9B0]",
      iconClass: "text-[#8A541C]",
      badgeText: "Pastry",
    };
  }
  if (key.includes("cookie")) {
    return {
      icon: Cookie,
      bgClass: "bg-gradient-to-br from-[#F2E6DA] to-[#DFC8B2]",
      iconClass: "text-[#694127]",
      badgeText: "Cookies",
    };
  }
  if (key.includes("donut") || key.includes("donat")) {
    return {
      icon: CircleDot,
      bgClass: "bg-gradient-to-br from-[#F7EAE4] to-[#E6CEC2]",
      iconClass: "text-[#7B4433]",
      badgeText: "Donuts",
    };
  }
  if (key.includes("drink") || key.includes("minum") || key.includes("kopi")) {
    return {
      icon: Coffee,
      bgClass: "bg-gradient-to-br from-[#EFE6DF] to-[#D9C6B8]",
      iconClass: "text-[#4E3120]",
      badgeText: "Drinks",
    };
  }

  return {
    icon: UtensilsCrossed,
    bgClass: "bg-gradient-to-br from-[#F5EFE6] to-[#E5D7C6]",
    iconClass: "text-[#5C3A21]",
    badgeText: "Bakery",
  };
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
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
  const visual = resolveCategoryVisual(categoryName);
  const Icon = visual.icon;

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

  if (variant === "thumb") {
    return (
      <div
        className={cn(
          "flex size-full items-center justify-center",
          visual.bgClass,
          className,
        )}
        aria-label={`Placeholder ${name}`}
      >
        <Icon className={cn("size-4", visual.iconClass)} aria-hidden="true" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex size-full flex-col items-center justify-center gap-1.5 px-3 text-center select-none",
        visual.bgClass,
        className,
      )}
      aria-label={`Belum ada foto untuk ${name}`}
    >
      <span className="flex size-11 items-center justify-center rounded-2xl bg-white/75 shadow-2xs ring-1 ring-black/5">
        <Icon className={cn("size-5", visual.iconClass)} aria-hidden="true" />
      </span>
      <span className="text-[10px] font-semibold tracking-wide text-[#5C3A21]/75">
        {getInitials(name)} · Belum ada foto
      </span>
    </div>
  );
}
