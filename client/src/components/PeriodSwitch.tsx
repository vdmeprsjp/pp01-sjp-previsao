import { cn } from "@/lib/utils";
import { useEffect, useRef } from "react";
import { RETURN_CUTOFF_HOUR, currentHour, formatDateBR, weekdayIndex, weekdayLabel } from "@shared/vdm";

/**
 * O período é o bloco de dias que termina na segunda-feira seguinte ao domingo
 * (o retorno é contado até as 10h de segunda). O início é o dia seguinte à
 * segunda anterior, então blocos de quinta a domingo também funcionam.
 */
export function periodEnd(isoDate: string) {
  const day = new Date(`${isoDate}T12:00:00-03:00`);
  while (day.getDay() !== 1) day.setDate(day.getDate() + 1);
  return day.toISOString().slice(0, 10);
}

/** Chave do período a que a data pertence (a segunda que o fecha). */
export function periodStart(isoDate: string) {
  return periodEnd(isoDate);
}

/** Lista de períodos (segundas de fechamento) que existem nos dias cadastrados, do mais antigo ao mais novo. */
export function periodStarts(dates: string[]) {
  return Array.from(new Set(dates.map(periodStart))).sort();
}

/** Dias cadastrados que formam o período do domingo informado. */
export function periodBlock(dates: string[], isoDate: string) {
  const end = periodEnd(isoDate);
  const previous = new Date(`${end}T12:00:00-03:00`);
  previous.setDate(previous.getDate() - 7);
  const from = previous.toISOString().slice(0, 10);
  return dates
    .filter(item => item > from && item <= end)
    .slice()
    .sort();
}

/** Período que contém hoje ou, se não houver, o próximo período cadastrado. */
export function defaultPeriod(periods: string[], today: string) {
  if (!periods.length) return "";
  const current = periodStart(today || periods[0]);
  if (periods.includes(current)) return current;
  const upcoming = periods.find(item => item >= current);
  return upcoming ?? periods[periods.length - 1];
}

/** Período a abrir: o do próximo dia com dados (não o que já passou). */
export function defaultPeriodFromDates(periods: string[], dates: string[], today: string) {
  if (!periods.length) return "";
  const next = nextFocusDate(dates, today);
  const key = next ? periodStart(next) : "";
  return periods.includes(key) ? key : defaultPeriod(periods, today);
}

/**
 * Data em foco por padrão: o próximo dia com dados. A segunda do retorno só conta
 * até as 10h — depois disso o período está fechado e o foco vai para o seguinte.
 */
export function nextFocusDate(dates: string[], today: string) {
  const sorted = [...dates].sort();
  if (!sorted.length) return "";
  const returnMondayOver = weekdayIndex(today) === 1 && currentHour() >= RETURN_CUTOFF_HOUR;
  const next = returnMondayOver
    ? sorted.find(item => item > today)
    : sorted.find(item => item >= today);
  return next ?? sorted[sorted.length - 1];
}

export function periodLabel(period: string, dates?: string[]) {
  const block = dates?.length ? periodBlock(dates, period) : [];
  const start = block[0] ?? period;
  const end = block[block.length - 1] ?? period;
  return `${weekdayLabel(start)} ${formatDateBR(start)} a ${weekdayLabel(end)} ${formatDateBR(end)}`;
}

export function PeriodSwitch({
  periods,
  value,
  onChange,
  dates,
}: {
  periods: string[];
  value: string;
  onChange: (period: string) => void;
  dates?: string[];
}) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [value]);
  if (periods.length <= 1) return null;
  return (
    <div className="scroll-x -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {periods.map(period => {
        const active = period === value;
        return (
          <button
            key={period}
            ref={active ? activeRef : undefined}
            type="button"
            onClick={() => onChange(period)}
            className={cn(
              "shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
              active
                ? "border-navy bg-navy text-white shadow-sm"
                : "border-line bg-white/90 text-navy hover:bg-mist"
            )}
          >
            {periodLabel(period, dates)}
          </button>
        );
      })}
    </div>
  );
}
