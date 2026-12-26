import { Link } from "wouter";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatDateBR, weekdayLabel, weekdayShortLabel, type DayRecord, type DayStats, type TotalsByCategory } from "@shared/vdm";
import { fmt, fmtPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PeriodTableProps {
  items: { day: DayRecord; stats: DayStats; totals: TotalsByCategory }[];
}



function shortDay(date: string) {
  const [, month, day] = date.split("-");
  return `${weekdayShortLabel(date)} ${day}/${month}`;
}

const CHANNELS: { key: "atm" | "avi" | "manual"; label: string }[] = [
  { key: "atm", label: "ATM" },
  { key: "avi", label: "AVI" },
  { key: "manual", label: "Manual" },
];

function share(part: number, total: number) {
  return total > 0 ? (part / total) * 100 : null;
}

/** AVI agrupa as passagens AVI e as demais passagens automáticas (tags). */
function meiosOf(actual: number, totals: TotalsByCategory) {
  const atm = totals.atm.actual;
  const avi = totals.avi.actual;
  const manual = totals.manual.actual;
  const tags = Math.max(0, actual - (atm + avi + manual));
  return { atm, avi: avi + tags, manual };
}

const PIE_COLORS: Record<"atm" | "avi" | "manual", string> = {
  manual: "#33b77c",
  avi: "#f5a623",
  atm: "#4a6b95",
};

export function PeriodTable({ items }: PeriodTableProps) {
  if (!items.length) return null;

  const sum = items.reduce(
    (acc, item) => {
      acc.total += item.stats.forecastTotal;
      acc.actual += item.stats.actualTotal;
      acc.ref += item.day.refTotal ?? 0;
      const meios = meiosOf(item.stats.actualTotal, item.totals);
      acc.atm += meios.atm;
      acc.avi += meios.avi;
      acc.manual += meios.manual;
      return acc;
    },
    { total: 0, actual: 0, ref: 0, atm: 0, avi: 0, manual: 0 }
  );
  const sumVariation = sum.ref > 0 ? (sum.total / sum.ref - 1) * 100 : null;
  const pieTotal = sum.actual;
  const pieData = CHANNELS.map(({ key, label }) => ({
    key,
    name: label,
    value: sum[key],
    color: PIE_COLORS[key],
  })).filter(entry => entry.value > 0);

  return (
    <section className="epr-card solid overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5 sm:px-4">
        <h2 className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-soft sm:text-[11px]">
          {weekdayLabel(items[0].day.date)} {formatDateBR(items[0].day.date)} a{" "}
          {weekdayLabel(items[items.length - 1].day.date)} {formatDateBR(items[items.length - 1].day.date)}
        </h2>
      </div>

      <table className="w-full table-fixed border-collapse text-sm">
        <thead>
          <tr className="text-[9px] uppercase tracking-wider text-ink-soft">
            <th className="w-[26%] px-2 py-1 text-left font-semibold sm:px-3">Dia</th>
            <th className="w-[26%] px-1 py-1 text-right font-semibold">
              2026
              <span className="block text-[8px] font-medium normal-case tracking-normal text-ink-soft">
                previsto · realizado
              </span>
            </th>
            <th className="w-[24%] px-1 py-1 text-right font-semibold">2025</th>
            <th className="w-[24%] px-2 py-1 text-right font-semibold">Δ</th>
          </tr>
        </thead>
        <tbody>
          {items.map(item => {
            const total = item.stats.forecastTotal;
            const actual = item.stats.actualTotal;
            const ref = item.day.refTotal ?? 0;
            const variation = ref > 0 ? (total / ref - 1) * 100 : null;
            const hasActual = item.stats.hoursWithActual > 0 && actual > 0;
            return [
              <tr key={item.day.date} className="border-t border-line/70">
                <td className="px-2 py-1 sm:px-3">
                  <Link href={`/previsao/${item.day.date}`} className="block hover:underline">
                    <span className="num text-[12px] font-semibold text-navy">{shortDay(item.day.date)}</span>
                    <span className="ml-1 hidden text-[9px] uppercase text-ink-soft lg:inline">
                      {weekdayLabel(item.day.date)}
                    </span>
                  </Link>
                </td>
                <td className="px-1 pt-1 text-right">
                  <p className="num text-[13px] font-bold leading-tight text-navy">{fmt(total)}</p>
                  <p className="num text-[10px] font-semibold leading-tight text-green-dark">
                    {hasActual ? fmt(actual) : "—"}
                  </p>
                </td>
                <td className="num px-1 pt-1 text-right align-top text-[13px] text-ink-soft">{fmt(ref)}</td>
                <td className="px-2 pt-1 text-right align-top">
                  {variation === null ? (
                    <span className="text-[11px] text-ink-soft">—</span>
                  ) : (
                    <span
                      className={cn(
                        "num rounded px-1 py-0.5 text-[10px] font-semibold",
                        variation >= 0 ? "bg-green-soft text-green-dark" : "bg-[#fdecec] text-[#b03a3a]"
                      )}
                    >
                      {variation >= 0 ? "+" : ""}
                      {fmtPercent(variation)}
                    </span>
                  )}
                </td>
              </tr>,
              hasActual && (
                <tr key={`${item.day.date}-meios`}>
                  <td colSpan={4} className="px-2 pb-1.5 pt-0 sm:px-3">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0 text-[9px] leading-tight">
                      {CHANNELS.map(({ key, label }) => {
                        const value = meiosOf(actual, item.totals)[key];
                        const pct = share(value, actual);
                        return (
                          <span key={key} className="text-ink-soft">
                            <span className="font-semibold uppercase tracking-wide text-navy">{label}</span>{" "}
                            <span className="num font-semibold text-navy">{fmt(value)}</span>
                            {pct !== null && <span className="num ml-0.5 text-green-dark">({fmtPercent(pct)})</span>}
                          </span>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
        <tfoot>
          <tr className="bg-navy text-white">
            <td className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide sm:px-3">Total</td>
            <td className="px-1 py-1 text-right">
              <p className="num text-[12px] font-bold leading-tight">{fmt(sum.total)}</p>
              <p className="num text-[10px] leading-tight text-green-soft">{sum.actual > 0 ? fmt(sum.actual) : "—"}</p>
            </td>
            <td className="num px-1 py-1 text-right text-[12px] text-white/80">{fmt(sum.ref)}</td>
            <td className="num px-2 py-1 text-right text-[10px] font-semibold">
              {sumVariation === null ? "—" : `${sumVariation >= 0 ? "+" : ""}${fmtPercent(sumVariation)}`}
            </td>
          </tr>
          <tr className="bg-navy text-white">
            <td colSpan={4} className="px-2 pb-1.5 pt-0 sm:px-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] leading-tight text-white/70">
                {CHANNELS.map(({ key, label }) => {
                  const value = sum[key];
                  const pct = share(value, sum.actual);
                  return (
                    <span key={key}>
                      <span className="font-semibold uppercase tracking-wide">{label}</span>{" "}
                      <span className="num font-semibold text-white">{value > 0 ? fmt(value) : "—"}</span>
                      {pct !== null && <span className="num ml-0.5 text-green-soft">{fmtPercent(pct)}</span>}
                    </span>
                  );
                })}
              </div>
            </td>
          </tr>
        </tfoot>
      </table>
      {pieData.length > 0 && pieTotal > 0 && (
        <div className="border-t border-line px-3 py-2 sm:px-4">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.12em] text-navy/70">
              Meios de pagamento · período
            </h3>
            <span className="num text-[10px] font-semibold text-navy/70">
              {fmt(pieTotal)} <span className="font-normal">realizados</span>
            </span>
          </div>
          <div className="mt-1 flex w-full max-w-[430px] items-center gap-2">
            <div className="h-[104px] w-[104px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={28}
                    outerRadius={50}
                    paddingAngle={1.5}
                    stroke="none"
                    isAnimationActive={false}
                  >
                    {pieData.map(entry => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      `${fmt(value)} (${fmtPercent(share(value, pieTotal) ?? 0)})`,
                      name,
                    ]}
                    contentStyle={{
                      borderRadius: 8,
                      border: "1px solid #dbe3ec",
                      fontSize: 12,
                      padding: "6px 10px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="min-w-0 flex-1 space-y-0.5 pr-0.5">
              {pieData.map(entry => {
                const pct = share(entry.value, pieTotal);
                return (
                  <li key={entry.key} className="flex items-center gap-1.5 text-[10.5px] leading-tight">
                    <span
                      className="h-2 w-2 shrink-0 rounded-sm ring-1 ring-inset ring-black/10"
                      style={{ backgroundColor: entry.color }}
                    />
                    <span className="truncate font-semibold uppercase tracking-wide text-navy">{entry.name}</span>
                    <span className="num ml-auto font-semibold text-navy">{fmt(entry.value)}</span>
                    <span className="num w-[46px] shrink-0 text-right font-semibold text-green-dark">
                      {pct !== null ? fmtPercent(pct) : "—"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
