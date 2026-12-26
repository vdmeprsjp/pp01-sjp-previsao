import { CalendarDays, Plus } from "lucide-react";
import { addDays, isReturnMonday, isSundayDate, parseISODate, weekdayShortLabel } from "@shared/vdm";
import { cn } from "@/lib/utils";



export function DateBar({
  dates,
  value,
  today,
  onChange,
  onNew,
  minimal = false,
}: {
  dates: string[];
  value: string | null;
  today: string;
  onChange: (date: string) => void;
  onNew: (date: string) => void;
  minimal?: boolean;
}) {
  const hasToday = dates.includes(today);

  return (
    <div className={minimal ? "w-full" : "flex flex-col gap-2 sm:flex-row sm:items-center"}>
      <div className={minimal ? "w-full" : "scroll-x -mx-1 flex-1 px-1"}>
        <div className={minimal ? "grid w-full grid-cols-4 gap-2" : "flex min-w-max items-center gap-1.5"}>
          {!hasToday && !minimal && (
            <button
              type="button"
              onClick={() => onNew(today)}
              className="inline-flex items-center gap-1 rounded-xl border border-dashed border-green/60 bg-green-soft/60 px-2.5 py-2 text-xs font-semibold text-green-dark transition hover:bg-green-soft"
            >
              <Plus className="h-3.5 w-3.5" />
              Hoje
            </button>
          )}
          {dates.map(date => {
            const selected = date === value;
            const weekday = weekdayShortLabel(date);
            const [, month, day] = date.split("-");
            // Segunda do retorno: faixa cinza com o aviso do corte das 10h.
            const returnMonday = minimal && isSundayDate(addDays(date, -1)) && isReturnMonday(date);
            return (
              <button
                key={date}
                type="button"
                onClick={() => onChange(date)}
                className={cn(
                  "relative flex flex-col items-center rounded-xl border transition",
                  minimal ? "px-2 py-2.5 shadow-sm" : "min-w-[62px] px-2.5 py-1.5",
                  returnMonday && "col-span-full",
                  returnMonday
                    ? selected
                      ? "border-slate-500 bg-slate-400 text-white shadow-sm"
                      : "border-slate-300 bg-slate-200 text-slate-700 hover:bg-slate-300/80"
                    : selected
                      ? "border-navy bg-navy text-white shadow-sm"
                      : "border-line bg-white text-ink hover:border-navy/30 hover:bg-navy-100/50"
                )}
              >
                <span
                  className={cn(
                    "uppercase tracking-wide",
                    minimal ? "text-[10px] sm:text-xs" : "text-[10px]",
                    selected ? "text-white/70" : "text-ink-soft"
                  )}
                >
                  {weekday}
                </span>
                <span className={cn("num font-semibold", minimal ? "text-base sm:text-lg" : "text-sm")}>
                  {day}/{month}
                </span>
                {returnMonday && (
                  <span
                    className={cn(
                      "mt-0.5 text-[9px] font-semibold uppercase tracking-wide",
                      selected ? "text-white/85" : "text-slate-600"
                    )}
                  >
                    Retorno madruga · seg até às 10h
                  </span>
                )}
                {date === today && (
                  <span
                    className={cn(
                      "absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full",
                      selected ? "bg-green" : "bg-green"
                    )}
                  />
                )}
              </button>
            );
          })}
          {!minimal && (
            <button
              type="button"
              onClick={() => onNew(value ?? today)}
              className="inline-flex items-center gap-1 rounded-xl border border-dashed border-line bg-white px-2.5 py-2 text-xs font-medium text-ink-soft transition hover:border-navy/40 hover:text-navy"
            >
              <Plus className="h-3.5 w-3.5" />
              Dia
            </button>
          )}
        </div>
      </div>

      <label className={minimal ? "hidden" : "flex items-center gap-2 rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs text-ink-soft"}>
        <CalendarDays className="h-4 w-4 text-navy" />
        <input
          type="date"
          value={value ?? ""}
          onChange={event => {
            if (event.target.value) onChange(event.target.value);
          }}
          className="num bg-transparent text-[13px] font-medium text-ink outline-none"
          aria-label="Escolher data"
        />
      </label>
    </div>
  );
}
