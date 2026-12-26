import { Link } from "wouter";
import { CornerDownRight } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SundayOption {
  date: string;
  label: string;
  remanescente: number | null;
}

export function SundaySwitch({
  options,
  active,
  variant = "dark",
  className,
}: {
  options: SundayOption[];
  active?: string | null;
  variant?: "dark" | "light";
  className?: string;
}) {
  if (options.length === 0) return null;

  return (
    <div
      className={cn(
        "flex w-full max-w-full items-center gap-1 overflow-x-auto rounded-xl p-1 sm:inline-flex sm:w-auto",
        variant === "dark" ? "bg-navy/70 ring-1 ring-white/15 backdrop-blur" : "border border-line bg-white",
        className
      )}
      role="tablist"
      aria-label="Separar retorno por domingo"
    >
      <span
        className={cn(
          "hidden shrink-0 items-center gap-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.14em] sm:flex",
          variant === "dark" ? "text-white/60" : "text-ink-soft"
        )}
      >
        <CornerDownRight className="h-3.5 w-3.5" />
        Retorno
      </span>
      {options.map(option => {
        const isActive = active === option.date;
        return (
          <Link
            key={option.date}
            href={`/remanescentes/${option.date}#retorno`}
            role="tab"
            aria-selected={isActive}
            className={cn(
              "flex flex-1 shrink-0 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:flex-none sm:justify-start",
              isActive
                ? "bg-green text-white shadow-sm"
                : variant === "dark"
                  ? "text-white/85 hover:bg-white/10 hover:text-white"
                  : "text-ink hover:bg-mist"
            )}
          >
            <span>Domingo {option.label}</span>
            <span
              className={cn(
                "num rounded px-1 py-0.5 text-[10px] font-bold",
                isActive
                  ? "bg-white/20 text-white"
                  : variant === "dark"
                    ? "bg-white/10 text-white/80"
                    : "bg-mist text-ink-soft"
              )}
            >
              {option.remanescente !== null ? option.remanescente.toLocaleString("pt-BR", { maximumFractionDigits: 0 }) : "—"}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

export function toSundayOptions(
  days: { day: { date: string; remanescente: number | null } }[]
): SundayOption[] {
  return days
    .filter(item => item.day.remanescente !== null)
    .sort((a, b) => a.day.date.localeCompare(b.day.date))
    .map(item => {
      const [, month, day] = item.day.date.split("-");
      return {
        date: item.day.date,
        label: `${day}/${month}`,
        remanescente: item.day.remanescente,
      };
    });
}
