import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Troca de bloco no monitor: setas compactas com o rótulo do bloco aberto.
 * Serve tanto para os períodos (qui–dom + segunda) quanto para as semanas da alta temporada.
 */
export function PeriodNav({
  keys,
  current,
  label,
  onChange,
}: {
  keys: string[];
  current: string | null;
  label: string;
  onChange: (key: string) => void;
}) {
  if (keys.length < 2) return null;
  const index = current ? keys.indexOf(current) : -1;
  const previous = index > 0 ? keys[index - 1] : null;
  const next = index >= 0 && index < keys.length - 1 ? keys[index + 1] : null;

  const buttonClass =
    "flex h-6 w-6 items-center justify-center rounded-full border border-line bg-white/70 text-navy transition disabled:opacity-25 disabled:cursor-default hover:bg-navy hover:text-white";

  return (
    <div className="flex items-center justify-center gap-2 text-[11px] text-ink-soft">
      <button
        type="button"
        aria-label="Anterior"
        className={buttonClass}
        disabled={!previous}
        onClick={() => previous && onChange(previous)}
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>
      <span className="rounded-full bg-white/60 px-2.5 py-0.5 font-semibold uppercase tracking-wide text-ink">{label}</span>
      <button
        type="button"
        aria-label="Próximo"
        className={buttonClass}
        disabled={!next}
        onClick={() => next && onChange(next)}
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
