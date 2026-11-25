"use client";

import { useId, useState } from "react";
import { formatNumber } from "@/lib/format";

interface ReportsTrendChartProps {
  title: string;
  description: string;
  data: Array<{ date: string; value: number }>;
  valueFormatter?: (value: number) => string;
  tone?: "emerald" | "blue" | "amber";
  unit?: string;
  isPercentage?: boolean;
}

export function ReportsTrendChart({
  title,
  description,
  data,
  valueFormatter = (val) => formatNumber(val),
  tone = "emerald",
  unit = "",
  isPercentage = false,
}: ReportsTrendChartProps) {
  const chartId = useId();
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const total = data.reduce((sum, item) => sum + item.value, 0);
  const maxValue = isPercentage
    ? 100
    : Math.max(...data.map((item) => item.value), 1);
  const avg =
    data.length > 0
      ? isPercentage
        ? Number((total / data.length).toFixed(1))
        : Math.round(total / data.length)
      : 0;

  const colorStyles = {
    emerald: {
      bar: "fill-primary/80 hover:fill-primary",
      activeBar: "fill-primary",
      badge: "bg-primary/10 text-primary",
    },
    blue: {
      bar: "fill-sky-600/80 hover:fill-sky-500",
      activeBar: "fill-sky-500",
      badge: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
    },
    amber: {
      bar: "fill-amber-500/80 hover:fill-amber-400",
      activeBar: "fill-amber-500",
      badge: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    },
  }[tone];

  const formatDateLabel = (dateStr: string) => {
    try {
      const parts = dateStr.split("-");
      if (parts.length === 3) {
        const monthNames = [
          "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
          "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
        ];
        const monthIndex = Number(parts[1]) - 1;
        return `${Number(parts[2])} ${monthNames[monthIndex] ?? ""}`;
      }
      return dateStr;
    } catch {
      return dateStr;
    }
  };

  const chartHeight = 150;
  const paddingX = 20;
  const paddingY = 20;
  const availableHeight = chartHeight - paddingY * 2;
  const count = Math.max(data.length, 1);
  const stepWidth = 100 / count;
  const barWidth = Math.max(1, Math.min(stepWidth * 0.7, 6));

  return (
    <div className="rounded-xl border border-border/80 bg-card p-5 shadow-sm transition hover:shadow-md">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-foreground tracking-tight">
            {title}
          </h3>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <div className="flex items-center gap-2">
          {!isPercentage && (
            <span
              className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold ${colorStyles.badge}`}
            >
              Total: {valueFormatter(total)} {unit}
            </span>
          )}
          <span className="inline-flex items-center rounded-md bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
            Rata-rata: {valueFormatter(avg)} {unit}
          </span>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-border/60 bg-muted/20 text-xs text-muted-foreground">
          Tidak ada data untuk periode ini
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 100 ${chartHeight}`}
            preserveAspectRatio="none"
            className="h-36 w-full overflow-visible"
            role="img"
            aria-label={title}
          >
            {/* Garis Grid Horizontal */}
            {[0, 0.5, 1].map((ratio) => {
              const y = paddingY + availableHeight * (1 - ratio);
              return (
                <line
                  key={ratio}
                  x1={paddingX * 0.2}
                  y1={y}
                  x2={100 - paddingX * 0.2}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity="0.08"
                  strokeDasharray="2,2"
                  strokeWidth="0.5"
                />
              );
            })}

            {/* Batang Diagram */}
            {data.map((item, index) => {
              const x = (index + 0.5) * stepWidth;
              const ratio = maxValue > 0 ? item.value / maxValue : 0;
              const height = Math.max(ratio * availableHeight, 1.5);
              const y = chartHeight - paddingY - height;
              const isHovered = hoveredIndex === index;

              return (
                <g key={`${chartId}-${item.date}-${index}`}>
                  <rect
                    x={x - barWidth / 2}
                    y={y}
                    width={barWidth}
                    height={height}
                    rx={1.5}
                    className={`cursor-pointer transition-colors ${
                      isHovered ? colorStyles.activeBar : colorStyles.bar
                    }`}
                    onMouseEnter={() => setHoveredIndex(index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  />
                  {/* Invisible hit box for hover */}
                  <rect
                    x={x - stepWidth / 2}
                    y={0}
                    width={stepWidth}
                    height={chartHeight}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIndex(index)}
                    onMouseLeave={() => setHoveredIndex(null)}
                  />
                </g>
              );
            })}
          </svg>

          {/* Tooltip Hover */}
          {hoveredIndex !== null && data[hoveredIndex] && (
            <div
              className="pointer-events-none absolute -top-8 z-10 -translate-x-1/2 transform rounded-md bg-popover px-2.5 py-1 text-xs font-semibold text-popover-foreground shadow-md border border-border/80 whitespace-nowrap"
              style={{
                left: `${((hoveredIndex + 0.5) / data.length) * 100}%`,
              }}
            >
              <span>{formatDateLabel(data[hoveredIndex].date)}: </span>
              <span className="font-bold">
                {valueFormatter(data[hoveredIndex].value)} {unit}
              </span>
            </div>
          )}

          {/* Label Sumbu Tanggal (Awal, Tengah, Akhir) */}
          <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
            <span>{formatDateLabel(data[0].date)}</span>
            {data.length > 2 && (
              <span>
                {formatDateLabel(data[Math.floor(data.length / 2)].date)}
              </span>
            )}
            {data.length > 1 && (
              <span>{formatDateLabel(data[data.length - 1].date)}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
