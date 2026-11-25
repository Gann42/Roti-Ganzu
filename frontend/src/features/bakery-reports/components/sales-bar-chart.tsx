"use client";

import { formatCurrency, formatNumber } from "@/lib/format";

export interface SalesChartDatum {
  date: string;
  transactions: number;
  revenue: number;
}

interface SalesBarChartProps {
  data: SalesChartDatum[];
  emptyMessage?: string;
}

function shortDateLabel(dateStr: string): string {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const monthNames = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Agu",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];
  const mIdx = Number(parts[1]) - 1;
  return `${Number(parts[2])} ${monthNames[mIdx] ?? parts[1]}`;
}

export function SalesBarChart({
  data,
  emptyMessage = "Belum ada transaksi penjualan pada periode ini.",
}: SalesBarChartProps) {
  const maxRevenue = Math.max(...data.map((d) => d.revenue), 0);

  if (data.length === 0 || maxRevenue === 0) {
    return (
      <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed bg-secondary/20 px-4 text-center text-xs text-muted-foreground">
        {emptyMessage}
      </div>
    );
  }

  const compactLabels = data.length > 12;

  return (
    <div className="space-y-3">
      <div className="flex h-52 items-end gap-1.5 overflow-x-auto rounded-xl border bg-background/60 px-3 pt-6 pb-3 sm:gap-2">
        {data.map((point, idx) => {
          const heightPct =
            maxRevenue > 0
              ? Math.max(
                  point.revenue > 0 ? 8 : 2,
                  Math.round((point.revenue / maxRevenue) * 100),
                )
              : 2;
          const showLabel =
            !compactLabels ||
            idx === 0 ||
            idx === data.length - 1 ||
            idx % Math.ceil(data.length / 7) === 0;

          return (
            <div
              key={point.date}
              className="group relative flex h-full min-w-[26px] flex-1 flex-col items-center justify-end gap-1.5"
              title={`${shortDateLabel(point.date)}: ${formatCurrency(point.revenue)} (${formatNumber(point.transactions)} trx)`}
            >
              {/* Hover Tooltip */}
              <div className="pointer-events-none absolute -top-2 z-10 hidden -translate-y-full whitespace-nowrap rounded-lg border bg-card px-2.5 py-1.5 text-[11px] shadow-md group-hover:block">
                <p className="font-semibold text-foreground">
                  {shortDateLabel(point.date)}
                </p>
                <p className="font-bold text-primary tabular-nums">
                  {formatCurrency(point.revenue)}
                </p>
                <p className="text-[10px] text-muted-foreground tabular-nums">
                  {formatNumber(point.transactions)} transaksi
                </p>
              </div>

              <div className="flex h-full w-full items-end justify-center">
                <div
                  className={`w-full max-w-9 rounded-t-md transition-all ${
                    point.revenue > 0
                      ? "bg-primary/85 group-hover:bg-primary"
                      : "bg-secondary"
                  }`}
                  style={{ height: `${heightPct}%` }}
                />
              </div>

              <span className="h-4 text-[10px] whitespace-nowrap text-muted-foreground tabular-nums">
                {showLabel ? shortDateLabel(point.date) : ""}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>Arahkan kursor ke batang grafik untuk melihat nominal harian.</span>
        <span className="font-medium text-foreground tabular-nums">
          Puncak harian: {formatCurrency(maxRevenue)}
        </span>
      </div>
    </div>
  );
}
