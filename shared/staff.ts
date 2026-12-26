export type ExtraShift = "normal" | "intermediario";

export interface ExtraSlot {
  name: string;
  shift: ExtraShift;
  /** Compareceu ao extra: true = sim, false = não, undefined = ainda não marcado. */
  attended?: boolean;
}

export const EXTRA_SHIFT_LABEL: Record<ExtraShift, string> = {
  normal: "Normal",
  intermediario: "Intermediário",
};

export interface StaffRecord {
  date: string;
  dayShift: number;
  nightShift: number;
  overtimeHours: number;
  absences: number;
  extraDay: ExtraSlot[];
  extraNight: ExtraSlot[];
  note: string | null;
  updatedBy: string | null;
  updatedAt: string | Date | null;
}

/** Vagas de extra por turno em cada dia (padrão: 5 diurno + 5 noturno). */
export const EXTRA_SLOTS_DEFAULT = 5;
export const EXTRA_SLOTS_BY_DATE: Record<string, number> = {
  // Natal: fluxo menor, 3 lugares em cada turno.
  "2026-12-25": 3,
};

export function extraSlotsForDate(date: string | null | undefined): number {
  return (date && EXTRA_SLOTS_BY_DATE[date]) || EXTRA_SLOTS_DEFAULT;
}
