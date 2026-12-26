import { Link } from "wouter";
import { Clock } from "lucide-react";
import { currentHour, formatHour, hourValue, type HourCell } from "@shared/vdm";
import { fmt, fmtSigned } from "@/lib/format";
import { cn } from "@/lib/utils";

const WINDOW = 6;

export function LastHours({
  date,
  today,
  hours,
  hasDay,
}: {
  date: string;
  today: string;
  hours: HourCell[];
  hasDay: boolean;
}) {
  const isToday = date === today;
  const now = currentHour();
  const end = isToday ? now : 23;
  const start = Math.max(0, end - (WINDOW - 1));

  const rows = Array.from({ length: end - start + 1 }, (_, index) => {
    const hour = start + index;
    const forecast = hourValue(hours, hour, "total", "forecast") ?? 0;
    const actual = hourValue(hours, hour, "total", "actual");
    return { hour, forecast, actual };
  });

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

  return (
    <section className="epr-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-navy-100 text-navy">
            <Clock className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-navy">VDM dos últimos horários</h2>
            <p className="text-xs text-ink-soft">
              {formatHour(start)} às {formatHour(end)} · {isToday ? "hoje até agora" : "fim do dia"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-[11px] text-ink-soft">
            realizado{" "}
            <span className="num font-semibold text-ink">{totals.count ? fmt(totals.actual) : "—"}</span> de{" "}
            <span className="num">{fmt(totals.forecast)}</span>
          </p>
          <Link href="/historico" className="text-xs font-semibold text-green-dark hover:underline">
            Histórico
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-px bg-line sm:grid-cols-6">
        {rows.map(row => {
          const isNow = isToday && row.hour === now;
          const hasActual = row.actual !== null;
          const diff = hasActual ? row.actual! - row.forecast : null;
          return (
            <div
              key={row.hour}
              className={cn("relative bg-white px-2.5 py-2.5", isNow && "bg-green-soft/70")}
            >
              <div className="flex items-center justify-between">
                <span className={cn("num text-[11px] font-semibold", isNow ? "text-green-dark" : "text-ink-soft")}>
                  {formatHour(row.hour)}
                </span>
                {isNow && <span className="h-1.5 w-1.5 rounded-full bg-green" />}
              </div>
              <p
                className={cn(
                  "num mt-0.5 text-lg font-bold leading-tight",
                  hasActual ? "text-navy" : "text-ink-soft/50"
                )}
              >
                {hasActual ? fmt(row.actual) : "—"}
              </p>
              <p className="num text-[10px] text-ink-soft">prev {fmt(row.forecast)}</p>
              {diff !== null && (
                <p
                  className={cn(
                    "num text-[10px] font-semibold",
                    Math.abs(diff) <= row.forecast * 0.05 ? "text-green-dark" : diff > 0 ? "text-navy" : "text-[#c08a1d]"
                  )}
                >
                  {fmtSigned(diff)}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {!hasDay && (
        <p className="border-t border-line px-4 py-2 text-[11px] text-ink-soft">
          Crie a previsão deste dia para comparar o realizado com o previsto.
        </p>
      )}
    </section>
  );
}
