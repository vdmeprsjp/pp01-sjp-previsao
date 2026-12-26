import { INDICATORS, type DayRecord, type IndicatorKey } from "@shared/vdm";
import { fmt } from "@/lib/format";
import { NumberField } from "@/components/NumberField";
import { cn } from "@/lib/utils";

export function IndicatorsCard({
  day,
  editable = true,
  onSave,
}: {
  day: DayRecord;
  editable?: boolean;
  onSave: (values: Partial<Record<IndicatorKey, number | null>>) => Promise<unknown>;
}) {
  return (
    <section className="epr-card overflow-hidden">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold text-navy">Indicadores do dia</h2>
        <p className="text-xs text-ink-soft">Descida, subida, fluxos e remanescente</p>
      </div>
      <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-3">
        {INDICATORS.map(indicator => {
          const value = day[indicator.key] ?? null;
          return (
            <div key={indicator.key} className={cn("bg-white px-3 py-3")}>
              <p className="label-xs leading-tight">{indicator.label}</p>
              {editable ? (
                <NumberField
                  compact
                  className="mt-1.5"
                  ariaLabel={indicator.label}
                  value={value}
                  onCommit={next => onSave({ [indicator.key]: next })}
                />
              ) : (
                <p className="num mt-1 text-lg font-semibold text-navy">{fmt(value)}</p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
