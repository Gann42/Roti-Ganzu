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

function compactCurrencyTick(value: number): string {
  if (value <= 0) return "0";
  if (value >= 1_000_000) {
    const jt = value / 1_000_000;
    return `${Number.isInteger(jt) ? jt : jt.toFixed(1).replace(".", ",")} jt`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)} rb`;
  }
  return formatNumber(Math.round(value));
}

export function SalesBarChart({
  data,
  emptyMessage = "Belum ada transaksi penjualan pada periode ini.",
}: SalesBarChartProps) {
  const maxRevenue = Math.max(...data.map((d) => d.revenue), 0);
  const totalRevenue = data.reduce((sum, d) => sum + d.revenue, 0);
  const totalTransactions = data.reduce((sum, d) => sum + d.transactions, 0);

  if (data.length === 0 || maxRevenue === 0) {
    return (
      <div className="flex h-[232px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-muted/25 px-4 text-center">
        <p className="text-[13px] font-medium text-foreground">
          Belum ada penjualan
        </p>
        <p className="mt-1 max-w-xs text-xs leading-5 text-muted-foreground">
          {emptyMessage}
        </p>
      </div>
    );
  }

  const compactLabels = data.length > 12;
  const yTicks = [maxRevenue, maxRevenue * 0.5, 0];

  return (
    <div>
      <div className="flex gap-2.5 sm:gap-3">
        {/* Skala Y-axis ringkas */}
        <div
          className="hidden h-[208px] shrink-0 flex-col justify-between text-right text-[10px] text-muted-foreground tabular-nums sm:flex"
          aria-hidden="true"
        >
          {yTicks.map((tick, idx) => (
            <span key={idx} className="leading-none">
              {idx === yTicks.length - 1 ? "Rp 0" : `Rp ${compactCurrencyTick(tick)}`}
            </span>
          ))}
        </div>

        <div className="relative h-[232px] min-w-0 flex-1">
          {/* Grid lines halus */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
            aria-hidden="true"
          >
            {[0, 1, 2].map((line) => (
              <div key={line} className="border-t border-border/60" />
            ))}
          </div>

          <div className="relative flex h-full items-end gap-1.5 sm:gap-2.5">
            {data.map((point, idx) => {
              const heightPct =
                maxRevenue > 0 && point.revenue > 0
                  ? Math.max(6, Math.round((point.revenue / maxRevenue) * 100))
                  : 0;
              const showLabel =
                !compactLabels ||
                idx === 0 ||
                idx === data.length - 1 ||
                idx % Math.ceil(data.length / 7) === 0;

              return (
                <div
                  key={point.date}
                  className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                  title={`${shortDateLabel(point.date)}: ${formatCurrency(point.revenue)} (${formatNumber(point.transactions)} trx)`}
                >
                  <div className="pointer-events-none absolute -top-1 z-10 hidden -translate-y-full whitespace-nowrap rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] shadow-[var(--shadow-raised)] group-hover:block">
                    <p className="font-medium text-foreground">
                      {shortDateLabel(point.date)}
                    </p>
                    <p className="mt-0.5 font-semibold text-primary tabular-nums">
                      {formatCurrency(point.revenue)}
                    </p>
                    <p className="text-[10px] text-muted-foreground tabular-nums">
                      {formatNumber(point.transactions)} transaksi
                    </p>
                  </div>

                  <div className="flex w-full flex-1 items-end justify-center pb-1">
                    <div
                      className={`w-full max-w-9 rounded-t-[4px] transition-colors ${
                        point.revenue > 0
                          ? "bg-primary/90 group-hover:bg-primary"
                          : "h-[2px] rounded-full bg-border"
                      }`}
                      style={point.revenue > 0 ? { height: `${heightPct}%` } : undefined}
                    />
                  </div>

                  <span className="h-4 text-[10px] whitespace-nowrap text-muted-foreground tabular-nums">
                    {showLabel ? shortDateLabel(point.date) : ""}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
        <span className="tabular-nums">
          {formatNumber(totalTransactions)} transaksi ·{" "}
          {formatCurrency(totalRevenue)}
        </span>
        <span className="font-medium text-foreground tabular-nums">
          Puncak {formatCurrency(maxRevenue)}
        </span>
      </div>
    </div>
  );
}
