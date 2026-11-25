"use client";

import { useId, useState } from "react";
import type { TrendPoint } from "@/types/dashboard";
import { formatNumber } from "@/lib/format";

interface DashboardTrendChartProps {
  title: string;
  description: string;
  data: TrendPoint[];
  valueFormatter?: (value: number) => string;
  tone?: "emerald" | "blue";
  unit?: string;
}

export function DashboardTrendChart({
  title,
  description,
  data,
  valueFormatter = (val) => formatNumber(val),
  tone = "emerald",
  unit = "",
}: DashboardTrendChartProps) {
  const chartId = useId();
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const total = data.reduce((sum, item) => sum + item.total, 0);
  const maxValue = Math.max(...data.map((item) => item.total), 1);
  const avg = data.length > 0 ? Math.round(total / data.length) : 0;

  const barColor =
    tone === "emerald"
      ? "fill-primary/85 hover:fill-primary"
      : "fill-sky-600/85 hover:fill-sky-500";

  const activeBarColor =
    tone === "emerald" ? "fill-primary" : "fill-sky-500";

  const badgeBg =
    tone === "emerald"
      ? "bg-primary/10 text-primary"
      : "bg-sky-500/10 text-sky-600 dark:text-sky-400";

  // Format tanggal pendek (misal: "12 Nov")
  const formatDateLabel = (dateStr: string) => {
    try {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        const monthNames = [
          "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
          "Jul", "Agu", "Sep", "Okt", "Nov", "Des"
        ];
        const monthIndex = Number(parts[1]) - 1;
        return `${Number(parts[2])} ${monthNames[monthIndex] ?? ""}`;
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const hoveredItem = hoveredIndex !== null ? data[hoveredIndex] : null;

  return (
    <div className="flex flex-col rounded-2xl border bg-card p-5 shadow-sm">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-foreground">
            {title}
          </h3>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-semibold ${badgeBg}`}>
            Total: {valueFormatter(total)} {unit}
          </span>
          <span className="inline-flex items-center rounded-lg bg-muted px-2.5 py-1 text-xs text-muted-foreground">
            Rata-rata: {valueFormatter(avg)} / hari
          </span>
        </div>
      </div>

      {/* Hover Info Banner */}
      <div className="mt-4 flex h-6 items-center text-xs">
        {hoveredItem ? (
          <div className="flex items-center gap-2 text-foreground animate-in fade-in duration-150">
            <span className="font-medium text-muted-foreground">
              {formatDateLabel(hoveredItem.date)}:
            </span>
            <span className="font-semibold text-primary">
              {valueFormatter(hoveredItem.total)} {unit}
            </span>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground/75">
            Arahkan kursor ke batang grafik untuk melihat rincian per tanggal.
          </span>
        )}
      </div>

      {/* SVG Bar Chart */}
      <div className="mt-2 h-44 w-full">
        {data.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            Tidak ada data untuk periode ini.
          </div>
        ) : (
          <svg
            className="size-full overflow-visible"
            viewBox="0 0 100 50"
            preserveAspectRatio="none"
            aria-label={`${title} chart`}
            role="img"
          >
            {/* Horizontal Grid lines */}
            <line
              x1="0"
              y1="45"
              x2="100"
              y2="45"
              className="stroke-border"
              strokeWidth="0.5"
            />
            <line
              x1="0"
              y1="25"
              x2="100"
              y2="25"
              className="stroke-border/40"
              strokeWidth="0.3"
              strokeDasharray="1,1"
            />
            <line
              x1="0"
              y1="5"
              x2="100"
              y2="5"
              className="stroke-border/40"
              strokeWidth="0.3"
              strokeDasharray="1,1"
            />

            {/* Bars */}
            {data.map((item, idx) => {
              const count = data.length;
              const barWidth = Math.max(1, 80 / count);
              const gap = 20 / (count + 1);
              const x = gap + idx * (barWidth + gap);

              const barHeight = Math.max(
                item.total > 0 ? (item.total / maxValue) * 38 : 0.8,
                0.8,
              );
              const y = 45 - barHeight;
              const isHovered = hoveredIndex === idx;

              return (
                <rect
                  key={`${chartId}-${item.date}`}
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barHeight}
                  rx={0.8}
                  className={`cursor-pointer transition-colors duration-150 ${
                    isHovered ? activeBarColor : barColor
                  }`}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex(null)}
                />
              );
            })}
          </svg>
        )}
      </div>

      {/* X-Axis Dates */}
      <div className="mt-1 flex justify-between border-t border-border pt-1.5 text-[10px] text-muted-foreground">
        <span>{data[0] ? formatDateLabel(data[0].date) : ""}</span>
        {data.length > 2 && (
          <span className="hidden sm:inline">
            {formatDateLabel(data[Math.floor(data.length / 2)]?.date ?? "")}
          </span>
        )}
        <span>
          {data[data.length - 1]
            ? formatDateLabel(data[data.length - 1]?.date ?? "")
            : ""}
        </span>
      </div>
    </div>
  );
}
