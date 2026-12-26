import { useMemo, useRef, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownToLine } from "lucide-react";
import {
  CATEGORIES,
  TAB_ORDER,
  currentHour,
  formatHour,
  hourValue,
  type CategoryKey,
  type HourCell,
  type TabKey,
} from "@shared/vdm";
import { fmt, fmtSigned } from "@/lib/format";
import { cn } from "@/lib/utils";
import { NumberField } from "@/components/NumberField";

interface HourlyPanelProps {
  date: string;
  today: string;
  hours: HourCell[];
  operator: string;
  onSetHour: (category: CategoryKey, hour: number, actual: number | null) => Promise<unknown>;
  onSetTotal: (hour: number, actual: number | null) => Promise<unknown>;
  chartOnly?: boolean;
  refHourly?: number[] | null;
}

const TAB_LABELS: Record<TabKey, string> = {
  total: "Total",
  leste: "Leste",
  oeste: "Oeste",
  manual: "Manual",
  avi: "AVI",
  atm: "ATM",
};

export function HourlyPanel({ date, today, hours, operator, onSetHour, onSetTotal, chartOnly = false, refHourly = null }: HourlyPanelProps) {
  const [tab, setTab] = useState<TabKey>("total");
  const tableRef = useRef<HTMLDivElement>(null);
  const isToday = date === today;
  const nowHour = currentHour();

  const rows = useMemo(() => {
    let cumulative = 0;
    return Array.from({ length: 24 }, (_, hour) => {
      const forecast = hourValue(hours, hour, tab, "forecast") ?? 0;
      const actual = hourValue(hours, hour, tab, "actual");
      if (actual !== null) cumulative += actual;
      return { hour, forecast, actual, cumulative, diff: actual === null ? null : actual - forecast };
    });
  }, [hours, tab]);

  const chartData = rows.map(row => ({
    hour: row.hour,
    label: formatHour(row.hour),
    previsto: Math.round(row.forecast),
    realizado: row.actual === null ? null : Math.round(row.actual),
    ref2025: tab === "total" && refHourly ? Math.round(refHourly[row.hour] ?? 0) : null,
  }));

  const totals = rows.reduce(
    (acc, row) => {
      acc.forecast += row.forecast;
      if (row.actual !== null) {
        acc.actual += row.actual;
        acc.count += 1;
      }
      return acc;
    },
    { forecast: 0, actual: 0, count: 0 }
  );

  function scrollToNow() {
    const row = tableRef.current?.querySelector<HTMLElement>(`[data-hour="${nowHour}"]`);
    row?.scrollIntoView({ behavior: "smooth", block: "center" });
    row?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
  }

  const tabColor = tab === "total" ? "#1b2d50" : CATEGORIES.find(c => c.key === tab)?.color ?? "#1b2d50";

  return (
    <section className="epr-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-navy">VDM por hora</h2>
          {!chartOnly && (
            <p className="text-xs text-ink-soft">
              {tab === "total" ? "Total = Leste + Oeste" : `Recorte ${TAB_LABELS[tab]}`} · digite o realizado ao lado de
              cada hora
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isToday && !chartOnly && (
            <button
              type="button"
              onClick={scrollToNow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-navy transition hover:border-green hover:text-green-dark"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
              Ir para {formatHour(nowHour)}
            </button>
          )}
        </div>
      </div>

      {!chartOnly && (
      <div className="scroll-x border-b border-line px-3 py-2">
        <div className="flex min-w-max items-center gap-1">
          {TAB_ORDER.map(key => {
            const active = key === tab;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-xs font-semibold transition",
                  active ? "bg-navy text-white shadow-sm" : "bg-mist text-ink-soft hover:bg-navy-100 hover:text-navy"
                )}
              >
                {TAB_LABELS[key]}
              </button>
            );
          })}
        </div>
      </div>

      )}
      <div className="px-2 pt-3 sm:px-4">
        <div className={chartOnly ? "h-[220px] w-full sm:h-[260px]" : "h-[200px] w-full sm:h-[230px]"}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 4, left: -18, bottom: 0 }} barGap={1}>
              <CartesianGrid stroke="#eef1f4" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: "#7a8b9c" }}
                interval={2}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: "#7a8b9c" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value: number) => (value >= 1000 ? `${Math.round(value / 1000)}k` : String(value))}
              />
              <Tooltip
                cursor={{ fill: "rgba(27,45,80,0.05)" }}
                contentStyle={{ borderRadius: 10, border: "1px solid #e2e7ec", fontSize: 12 }}
                formatter={(value, name) => [value === null || value === undefined ? "—" : fmt(Number(value)), String(name)]}
                labelFormatter={(label: string) => `Hora ${label}`}
              />
              <Bar
                dataKey="previsto"
                name="Previsto"
                fill="#c9d4e3"
                radius={[3, 3, 0, 0]}
                maxBarSize={14}
                isAnimationActive={false}
              />
              <Bar
                dataKey="realizado"
                name="Realizado"
                fill={tabColor === "#1b2d50" ? "#33b77c" : tabColor}
                radius={[3, 3, 0, 0]}
                maxBarSize={14}
                isAnimationActive={false}
              />
              {tab === "total" && refHourly && (
                <Line
                  type="monotone"
                  dataKey="ref2025"
                  name="2025"
                  stroke="#7a8b9c"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  dot={false}
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="mb-2 flex items-center justify-center gap-4 text-[11px] text-ink-soft">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm bg-[#c9d4e3]" /> Previsto
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm" style={{ background: tabColor === "#1b2d50" ? "#33b77c" : tabColor }} /> Realizado
          </span>
          {tab === "total" && refHourly && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 rounded bg-[#7a8b9c]" /> 2025
            </span>
          )}
        </div>
      </div>

      {!chartOnly && (
        <>
      <div ref={tableRef} className="scroll-x mt-1">
        <table className="w-full min-w-[430px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-mist/95 backdrop-blur">
            <tr className="text-left text-[10px] uppercase tracking-wider text-ink-soft">
              <th className="px-3 py-2 font-semibold">Hora</th>
              <th className="px-2 py-2 text-right font-semibold">Previsto</th>
              <th className="px-2 py-2 text-right font-semibold">Realizado</th>
              <th className="hidden px-2 py-2 text-right font-semibold sm:table-cell">Diferença</th>
              <th className="hidden px-3 py-2 text-right font-semibold sm:table-cell">Acumulado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const isNow = isToday && row.hour === nowHour;
              const hasActual = row.actual !== null;
              return (
                <tr
                  key={row.hour}
                  data-hour={row.hour}
                  className={cn(
                    "border-t border-line/70 transition",
                    isNow ? "bg-green-soft/70" : row.hour % 2 === 1 ? "bg-white" : "bg-[#fafbfc]"
                  )}
                >
                  <td className="whitespace-nowrap px-3 py-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <span className={cn("num text-[13px] font-semibold", isNow ? "text-green-dark" : "text-ink")}>
                        {formatHour(row.hour)}
                      </span>
                      {isNow && (
                        <span className="rounded bg-green px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                          agora
                        </span>
                      )}
                      {hasActual && !isNow && <span className="h-1.5 w-1.5 rounded-full bg-green/70" />}
                    </span>
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    <span className="num text-[13px] text-ink-soft">{fmt(row.forecast)}</span>
                  </td>
                  <td className="w-[104px] px-2 py-1.5">
                    <NumberField
                      compact
                      ariaLabel={`Realizado de ${formatHour(row.hour)} — ${TAB_LABELS[tab]}`}
                      value={row.actual}
                      placeholder="—"
                      onCommit={value =>
                        tab === "total" ? onSetTotal(row.hour, value) : onSetHour(tab, row.hour, value)
                      }
                    />
                  </td>
                  <td className="hidden px-2 py-1.5 text-right sm:table-cell">
                    {row.diff === null ? (
                      <span className="text-ink-soft/50">—</span>
                    ) : (
                      <span
                        className={cn(
                          "num text-[12px] font-semibold",
                          Math.abs(row.diff) <= row.forecast * 0.05
                            ? "text-green-dark"
                            : row.diff > 0
                              ? "text-navy"
                              : "text-[#c08a1d]"
                        )}
                      >
                        {fmtSigned(row.diff)}
                      </span>
                    )}
                  </td>
                  <td className="hidden px-3 py-1.5 text-right sm:table-cell">
                    <span className="num text-[12px] text-ink-soft">{hasActual ? fmt(row.cumulative) : "—"}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="sticky bottom-0 bg-navy text-white">
            <tr>
              <td className="px-3 py-2.5 text-xs font-semibold uppercase tracking-wide">Total</td>
              <td className="num px-2 py-2.5 text-right text-[13px] font-semibold">{fmt(totals.forecast)}</td>
              <td className="num px-2 py-2.5 text-right text-[13px] font-semibold text-green-soft">
                {totals.count ? fmt(totals.actual) : "—"}
              </td>
              <td className="hidden px-2 py-2.5 text-right sm:table-cell">
                <span className="num text-[12px] text-white/80">
                  {totals.count ? fmtSigned(totals.actual - totals.forecast) : "—"}
                </span>
              </td>
              <td className="hidden px-3 py-2.5 text-right sm:table-cell">
                <span className="text-[11px] text-white/70">
                  {totals.count ? `${totals.count} h lançada(s)` : "sem lançamento"}
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {tab === "total" && (
        <p className="border-t border-line px-4 py-2 text-[11px] text-ink-soft">
          No Total, o valor lançado é dividido entre Leste e Oeste na mesma proporção da previsão daquela hora.
        </p>
      )}
        </>
      )}
    </section>
  );
}
