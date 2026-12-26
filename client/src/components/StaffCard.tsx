import { Link } from "wouter";
import { ArrowUpRight, UserRound, Users } from "lucide-react";
import { formatDateBR } from "@shared/vdm";
import type { StaffRecord } from "@shared/staff";
import { fmt } from "@/lib/format";
import { NumberField } from "@/components/NumberField";
import { cn } from "@/lib/utils";

export function StaffCard({
  date,
  record,
  onSave,
  loading,
}: {
  date: string;
  record: StaffRecord | null | undefined;
  onSave: (values: Partial<Pick<StaffRecord, "dayShift" | "nightShift" | "overtimeHours" | "absences">>) => Promise<unknown>;
  loading?: boolean;
}) {
  const day = record?.dayShift ?? 0;
  const night = record?.nightShift ?? 0;
  const total = day + night;

  return (
    <section className="epr-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-navy">
            <Users className="h-4 w-4 text-green-dark" />
            Quadro de funcionários
          </h2>
          <p className="text-xs text-ink-soft">Diurno + noturno · horas extras e faltas · {formatDateBR(date)}</p>
        </div>
        <Link href="/equipe" className="inline-flex items-center gap-1 text-xs font-semibold text-green-dark hover:underline">
          Ver histórico
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-px bg-line sm:grid-cols-5">
        <div className="col-span-2 flex items-center gap-3 bg-navy px-4 py-4 text-white sm:col-span-1">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/12">
            <UserRound className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] uppercase tracking-[0.12em] text-white/60">Total</p>
            <p className="num text-2xl font-bold leading-tight">{fmt(total)}</p>
            <p className="text-[10px] text-white/60">
              {fmt(day)} diurno · {fmt(night)} noturno
            </p>
          </div>
        </div>

        <div className="bg-white px-3 py-3">
          <p className="label-xs">Diurno</p>
          <NumberField
            compact
            className="mt-1.5"
            ariaLabel="Funcionários no diurno"
            value={day}
            disabled={loading}
            onCommit={value => onSave({ dayShift: Math.round(value ?? 0) })}
          />
        </div>

        <div className="bg-white px-3 py-3">
          <p className="label-xs">Noturno</p>
          <NumberField
            compact
            className="mt-1.5"
            ariaLabel="Funcionários no noturno"
            value={night}
            disabled={loading}
            onCommit={value => onSave({ nightShift: Math.round(value ?? 0) })}
          />
        </div>

        <div className="bg-white px-3 py-3">
          <p className="label-xs">Horas extras</p>
          <NumberField
            compact
            className="mt-1.5"
            ariaLabel="Horas extras do dia"
            value={record?.overtimeHours ?? 0}
            disabled={loading}
            onCommit={value => onSave({ overtimeHours: value ?? 0 })}
          />
          <p className="mt-1 text-[10px] text-ink-soft">horas no dia</p>
        </div>

        <div className="bg-white px-3 py-3">
          <p className="label-xs">Faltas</p>
          <NumberField
            compact
            className="mt-1.5"
            ariaLabel="Faltas do dia"
            value={record?.absences ?? 0}
            disabled={loading}
            onCommit={value => onSave({ absences: Math.round(value ?? 0) })}
          />
          <p className={cn("mt-1 text-[10px]", (record?.absences ?? 0) > 0 ? "font-semibold text-[#c08a1d]" : "text-ink-soft")}>
            {(record?.absences ?? 0) > 0 ? "atenção à escala" : "sem faltas"}
          </p>
        </div>
      </div>
    </section>
  );
}
