import { fmt } from "@/lib/format";

export interface StaffPanelSlot {
  name?: string;
  shift?: string | null;
}

interface MonitorStaffPanelProps {
  dayShift: number | undefined;
  nightShift: number | undefined;
  extraDay: StaffPanelSlot[];
  extraNight: StaffPanelSlot[];
}

function nomeados(list: StaffPanelSlot[]) {
  return list.filter(slot => (slot.name ?? "").trim().length > 0);
}

/** Equipe do dia no monitor: funcionários, extras e horário intermediário. */
export function MonitorStaffPanel({ dayShift, nightShift, extraDay, extraNight }: MonitorStaffPanelProps) {
  const dayExtras = nomeados(extraDay);
  const nightExtras = nomeados(extraNight);
  const intermedios = [...dayExtras, ...nightExtras]
    .filter(slot => slot.shift === "intermediario")
    .map(slot => slot.name!.trim());

  const rows = [
    { label: "Funcionários diurno", value: fmt(dayShift ?? 0), tone: "text-navy" },
    { label: "Extras diurno", value: fmt(dayExtras.length), tone: "text-[#d98a00]" },
    { label: "Funcionários noturno", value: fmt(nightShift ?? 0), tone: "text-navy" },
    { label: "Extras noturno", value: fmt(nightExtras.length), tone: "text-[#d98a00]" },
  ];

  return (
    <div className="epr-card flex h-full flex-col gap-1 bg-white/90 px-3 py-2">
      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-ink-soft">Equipe do dia</p>
      {rows.map(row => (
        <div key={row.label} className="flex items-center justify-between gap-2 border-b border-black/5 pb-1 last-of-type:border-0">
          <span className="text-[11px] font-medium text-ink-soft">{row.label}</span>
          <span className={`num text-base font-bold leading-none ${row.tone}`}>{row.value}</span>
        </div>
      ))}
      <div className="mt-0.5 rounded-md bg-green-soft px-2 py-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-green-dark">Horário intermediário</span>
          <span className="num text-base font-bold leading-none text-green-dark">{fmt(intermedios.length)}</span>
        </div>
        <p className="mt-0.5 truncate text-[10px] text-ink-soft">{intermedios.length ? intermedios.join(", ") : "ninguém"}</p>
      </div>
    </div>
  );
}
