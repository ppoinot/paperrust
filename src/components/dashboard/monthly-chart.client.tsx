import "@tanstack/react-start/client-only";
import { useId, useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export type MonthPoint = { month: string; count: number };

const MONTH_FR = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

function formatMonthLabel(value: string, longSeries: boolean): string {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return value;
  const year = m[1]!;
  const idx = Number(m[2]) - 1;
  const name = MONTH_FR[idx] ?? m[2];
  if (longSeries) return year;
  return name;
}

function formatMonthTitle(value: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return value;
  const year = m[1]!;
  const idx = Number(m[2]) - 1;
  const name = MONTH_FR[idx] ?? m[2];
  return `${name} ${year}`;
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ value?: number }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const value = payload[0]?.value ?? 0;
  return (
    <div className="rounded-xl border border-[var(--atelier-border)] bg-[var(--atelier-card)] px-3 py-2 shadow-[var(--atelier-shadow)]">
      <p className="text-[11px] text-[var(--atelier-muted)]">{formatMonthTitle(String(label ?? ""))}</p>
      <p className="mt-0.5 text-sm font-medium text-[var(--atelier-fg)] tabular-nums">
        {value} {value === 1 ? "entrée" : "entrées"}
      </p>
    </div>
  );
}

/** Isolated so Accueil can lazy-load recharts out of the main chunk. */
export function MonthlyChart({ data }: { data: MonthPoint[] }) {
  const gradId = useId().replace(/:/g, "");
  const longSeries = data.length > 24;
  const tickEvery = longSeries ? Math.max(1, Math.ceil(data.length / 6)) : 0;
  const peak = useMemo(() => Math.max(1, ...data.map((d) => d.count)), [data]);

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id={`atelier-month-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--atelier-accent)" stopOpacity={0.45} />
            <stop offset="55%" stopColor="var(--atelier-accent)" stopOpacity={0.12} />
            <stop offset="100%" stopColor="var(--atelier-accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid
          vertical={false}
          stroke="var(--atelier-border)"
          strokeDasharray="3 6"
          strokeOpacity={0.85}
        />
        <XAxis
          dataKey="month"
          tick={{ fontSize: 11, fill: "var(--atelier-muted)" }}
          axisLine={false}
          tickLine={false}
          minTickGap={longSeries ? 28 : 10}
          interval={longSeries ? tickEvery - 1 : 0}
          tickFormatter={(value: string) => formatMonthLabel(value, longSeries)}
          dy={4}
        />
        <YAxis
          domain={[0, Math.ceil(peak * 1.15)]}
          tick={{ fontSize: 10, fill: "var(--atelier-faint)" }}
          axisLine={false}
          tickLine={false}
          width={36}
          tickCount={4}
          allowDecimals={false}
        />
        <Tooltip
          cursor={{
            stroke: "var(--atelier-accent)",
            strokeWidth: 1,
            strokeDasharray: "4 4",
            strokeOpacity: 0.55,
          }}
          content={<ChartTooltip />}
        />
        <Area
          type="monotone"
          dataKey="count"
          stroke="var(--atelier-accent)"
          strokeWidth={2.25}
          fill={`url(#atelier-month-${gradId})`}
          activeDot={{
            r: 4.5,
            strokeWidth: 2,
            stroke: "var(--atelier-card)",
            fill: "var(--atelier-accent)",
          }}
          dot={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
