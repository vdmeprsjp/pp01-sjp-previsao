import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { fmt } from "@/lib/format";
import { formatDateBR, weekdayShortLabel } from "@shared/vdm";
import { ALTA_TEMPORADA } from "@shared/altaTemporada";

/** Acima de 37 mil o dia fica vermelho. */
export const SEASON_RED_ABOVE = 37_000;

/**
 * Barra do monitor na alta temporada: botões de todos os dias da temporada,
 * em linha rolável, com o previsto de cada dia e vermelho acima de 37 mil.
 */
export function SeasonDayBar({
  dates,
  value,
  today,
  forecasts,
  onChange,
}: {
  dates: string[];
  value: string | null;
  today: string;
  forecasts: Map<string, number>;
  onChange: (date: string) => void;
}) {
  const refs = new Map(ALTA_TEMPORADA.map(item => [item.date, item]));
  const activeRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [value]);

  return (
    <div className="scroll-x -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {dates.map(date => {
        const selected = date === value;
        const forecast = forecasts.get(date) ?? 0;
        const ref = refs.get(date);
        const ref2025 = ref?.ref2025.total ?? 0;
        const ref2024 = ref?.ref2024Total ?? 0;
        const red = forecast > SEASON_RED_ABOVE;
        const [, month, day] = date.split("-");
        return (
          <button
            key={date}
            ref={selected ? activeRef : undefined}
            type="button"
            onClick={() => onChange(date)}
            className={cn(
              "relative flex min-w-[70px] shrink-0 flex-col items-center rounded-xl border px-1.5 py-1.5 shadow-sm transition",
              selected
                ? "border-navy bg-navy text-white"
                : red
                  ? "border-[#e53935] bg-[#e53935] text-white hover:bg-[#c62828]"
                  : "border-line bg-white text-ink hover:border-navy/30 hover:bg-navy-100/50"
            )}
          >
            <span
              className={cn(
                "text-[10px] uppercase tracking-wide",
                selected ? "text-white/70" : red ? "text-white/80" : "text-ink-soft"
              )}
            >
              {weekdayShortLabel(date)}
            </span>
            <span className="num text-sm font-semibold leading-tight">
              {day}/{month}
            </span>
            <span className={cn("num text-[13px] font-bold leading-tight", red && !selected ? "text-white" : "text-navy")}>
              {forecast > 0 ? fmt(forecast) : "—"}
            </span>
            <span
              className={cn(
                "num text-[9px] leading-tight",
                selected ? "text-white/75" : red ? "text-white/90" : "text-ink-soft"
              )}
            >
              25 {ref2025 ? fmt(ref2025) : "—"}
            </span>
            <span
              className={cn(
                "num text-[9px] leading-tight",
                selected ? "text-white/60" : red ? "text-white/75" : "text-ink-soft/80"
              )}
            >
              24 {ref2024 ? fmt(ref2024) : "—"}
            </span>
            {date === today && <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-green" />}
          </button>
        );
      })}
    </div>
  );
}
