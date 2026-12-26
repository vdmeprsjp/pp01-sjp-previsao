export const TIMEZONE = "America/Sao_Paulo";

export const CATEGORY_KEYS = ["leste", "oeste", "manual", "avi", "atm"] as const;
export type CategoryKey = (typeof CATEGORY_KEYS)[number];
export type TabKey = CategoryKey | "total";

export interface CategoryDef {
  key: CategoryKey;
  label: string;
  short: string;
  color: string;
  hint: string;
}

export const CATEGORIES: CategoryDef[] = [
  { key: "leste", label: "VDM Leste", short: "Leste", color: "#1b2d50", hint: "Sentido litoral (Leste)" },
  { key: "oeste", label: "VDM Oeste", short: "Oeste", color: "#4a6b95", hint: "Sentido Curitiba (Oeste)" },
  { key: "manual", label: "VDM Manual", short: "Manual", color: "#33b77c", hint: "Operação manual (dentro do Leste)" },
  { key: "avi", label: "VDM AVI", short: "AVI", color: "#f5a623", hint: "Passagens AVI" },
  { key: "atm", label: "VDM ATM", short: "ATM", color: "#7a8b9c", hint: "Atendimento ATM" },
];

export const TAB_ORDER: TabKey[] = ["total", "leste", "oeste", "manual", "avi", "atm"];

export const INDICATORS = [
  { key: "descidaLitoral", label: "Descida Litoral", short: "Descida Litoral" },
  { key: "subidaCuritiba", label: "Subida Curitiba", short: "Subida Curitiba" },
  { key: "fluxoPr410", label: "Fluxo PR-410 · Graciosa", short: "PR-410" },
  { key: "fluxoPr412", label: "Fluxo PR-412 · Guaratuba", short: "PR-412" },
  { key: "remanescente", label: "Remanescente", short: "Remanescente" },
  { key: "retornoDom", label: "Retorno Dom", short: "Retorno Dom" },
] as const;

export type IndicatorKey = (typeof INDICATORS)[number]["key"];

export interface HourCell {
  hour: number;
  category: CategoryKey;
  forecast: number;
  actual: number | null;
  updatedBy?: string | null;
  updatedAt?: string | Date | null;
}

export interface DayRecord {
  id: number;
  date: string;
  weekday: string;
  refTotal: number | null;
  refLeste: number | null;
  refOeste: number | null;
  refManual: number | null;
  refAvi: number | null;
  refAtm: number | null;
  refHourly: number[] | null;
  refRemanescente: number | null;
  refRetornoDom: number | null;
  descidaLitoral: number | null;
  subidaCuritiba: number | null;
  fluxoPr410: number | null;
  fluxoPr412: number | null;
  remanescente: number | null;
  retornoDom: number | null;
  rainAdjustPct: number;
  rainBaseTotal: number | null;
  note: string | null;
  updatedBy: string | null;
  updatedAt: string | Date | null;
}

export interface UpdateEntry {
  id: number;
  hour: number | null;
  category: string | null;
  field: string;
  value: number | null;
  previous: number | null;
  by: string | null;
  createdAt: string | Date;
}

export interface CategoryTotal {
  forecast: number;
  actual: number;
  hasActual: boolean;
}

export type TotalsByCategory = Record<CategoryKey, CategoryTotal>;

export interface DayStats {
  forecastTotal: number;
  actualTotal: number;
  remaining: number;
  percent: number;
  hoursWithActual: number;
  lastUpdate: string | null;
  lastUpdateBy: string | null;
}

export interface DaySummary {
  day: DayRecord;
  totals: TotalsByCategory;
  stats: DayStats;
}

export function hourValue(
  hours: HourCell[],
  hour: number,
  tab: TabKey,
  field: "forecast" | "actual"
): number | null {
  const pick = (key: CategoryKey) => {
    const cell = hours.find(h => h.hour === hour && h.category === key);
    if (!cell) return field === "forecast" ? 0 : null;
    const value = field === "forecast" ? cell.forecast : cell.actual;
    return value === undefined ? null : value;
  };
  if (tab === "total") {
    const leste = pick("leste") ?? 0;
    const oeste = pick("oeste") ?? 0;
    if (field === "actual" && pick("leste") === null && pick("oeste") === null) return null;
    return leste + oeste;
  }
  return pick(tab);
}

export function categoryTotals(hours: HourCell[]): TotalsByCategory {
  const totals = {} as TotalsByCategory;
  for (const key of CATEGORY_KEYS) {
    const cells = hours.filter(h => h.category === key);
    const forecast = cells.reduce((sum, c) => sum + (c.forecast || 0), 0);
    const actualCells = cells.filter(c => c.actual !== null && c.actual !== undefined);
    const actual = actualCells.reduce((sum, c) => sum + (c.actual || 0), 0);
    totals[key] = { forecast, actual, hasActual: actualCells.length > 0 };
  }
  return totals;
}

export function dayStats(hours: HourCell[]): DayStats {
  const totals = categoryTotals(hours);
  const forecastTotal = totals.leste.forecast + totals.oeste.forecast;
  const actualTotal = totals.leste.actual + totals.oeste.actual;
  const remaining = Math.max(0, forecastTotal - actualTotal);
  const percent = forecastTotal > 0 ? (actualTotal / forecastTotal) * 100 : 0;
  const actualCells = hours.filter(h => (h.category === "leste" || h.category === "oeste") && h.actual !== null);
  const hoursWithActual = new Set(actualCells.map(h => h.hour)).size;
  let lastUpdate: string | null = null;
  let lastUpdateBy: string | null = null;
  for (const cell of hours) {
    if (!cell.updatedAt) continue;
    const time = new Date(cell.updatedAt).getTime();
    if (!lastUpdate || time > new Date(lastUpdate).getTime()) {
      lastUpdate = new Date(cell.updatedAt).toISOString();
      lastUpdateBy = cell.updatedBy ?? null;
    }
  }
  return { forecastTotal, actualTotal, remaining, percent, hoursWithActual, lastUpdate, lastUpdateBy };
}

/** Current hour (0-23) in São Paulo. */
export function currentHour(date = new Date()): number {
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TIMEZONE,
    hour: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = parts.find(p => p.type === "hour")?.value ?? "0";
  return Number(hour) % 24;
}

/** YYYY-MM-DD of "now" in São Paulo. */
export function todayISO(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function parseISODate(dateISO: string): Date {
  const [year, month, day] = dateISO.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, 12, 0, 0);
}

export function formatISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(dateISO: string, days: number): string {
  const date = parseISODate(dateISO);
  date.setDate(date.getDate() + days);
  return formatISODate(date);
}

const WEEKDAYS = ["DOMINGO", "SEGUNDA", "TERÇA", "QUARTA", "QUINTA", "SEXTA", "SÁBADO"];
const WEEKDAYS_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
/**
 * Períodos operacionais da planilha: algumas datas seguem o calendário da operação
 * (quinta, sexta, sábado e domingo) mesmo caindo em outro dia da semana no calendário civil.
 */
const WEEKDAY_OVERRIDES: Record<string, number> = {};
/** Dia da semana operacional (0 = domingo) da data. */
export function weekdayIndex(dateISO: string): number {
  const override = WEEKDAY_OVERRIDES[dateISO];
  if (override !== undefined) return override;
  return parseISODate(dateISO).getDay();
}
/** O dia é o domingo operacional (fechamento do período). */
export function isSundayDate(dateISO: string): boolean {
  return weekdayIndex(dateISO) === 0;
}
export function weekdayShortLabel(dateISO: string): string {
  return WEEKDAYS_SHORT[weekdayIndex(dateISO)] ?? "";
}
export function weekdayOf(dateISO: string): string {
  return WEEKDAYS[weekdayIndex(dateISO)] ?? "";
}
export function weekdayLabel(dateISO: string): string {
  const name = weekdayOf(dateISO);
  return name.charAt(0) + name.slice(1).toLowerCase();
}

export function formatDateBR(dateISO: string): string {
  const [year, month, day] = dateISO.split("-");
  return `${day}/${month}/${year}`;
}

export function formatShortDate(dateISO: string): string {
  const [, month, day] = dateISO.split("-");
  return `${day}/${month}`;
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}h`;
}

export function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function sumCategory(hours: HourCell[], key: CategoryKey): number {
  return hours.filter(h => h.category === key).reduce((sum, h) => sum + (h.forecast || 0), 0);
}

export function hourlyTotalForecast(hours: HourCell[], hour: number): number {
  return (hourValue(hours, hour, "leste", "forecast") ?? 0) + (hourValue(hours, hour, "oeste", "forecast") ?? 0);
}

/** Day periods used to highlight the remaining flow. */
export interface PeriodDef {
  key: string;
  label: string;
  short: string;
  from: number;
  to: number;
}

export const PERIODS: PeriodDef[] = [
  { key: "madrugada", label: "Madrugada", short: "Madrugada", from: 0, to: 5 },
  { key: "manha", label: "Manhã", short: "Manhã", from: 6, to: 11 },
  { key: "tarde", label: "Tarde", short: "Tarde", from: 12, to: 17 },
  { key: "noite", label: "Noite", short: "Noite", from: 18, to: 23 },
];

export interface PeriodStats {
  period: PeriodDef;
  forecast: number;
  actual: number;
  remaining: number;
  hasActual: boolean;
  hours: number;
  percent: number;
}

export function periodStats(hours: HourCell[], period: PeriodDef, tab: TabKey = "total"): PeriodStats {
  let forecast = 0;
  let actual = 0;
  let hasActual = false;
  for (let hour = period.from; hour <= period.to; hour++) {
    forecast += hourValue(hours, hour, tab, "forecast") ?? 0;
    const value = hourValue(hours, hour, tab, "actual");
    if (value !== null) {
      actual += value;
      hasActual = true;
    }
  }
  const remaining = Math.max(0, forecast - actual);
  return {
    period,
    forecast,
    actual,
    remaining,
    hasActual,
    hours: period.to - period.from + 1,
    percent: forecast > 0 ? (actual / forecast) * 100 : 0,
  };
}

export function allPeriodStats(hours: HourCell[], tab: TabKey = "total"): PeriodStats[] {
  return PERIODS.map(period => periodStats(hours, period, tab));
}

/**
 * Regra EPR: Graciosa (PR-410) é 2,7% e Guaratuba (PR-412) 1,5% do VDM leste
 * realizado de cada dia. No domingo a base é a soma do leste realizado de
 * quinta a sábado — o próprio domingo não entra no cálculo.
 */
export const SERRA_FLOW = { pr410: 0.027, pr412: 0.015 } as const;

/** Quinta e domingo: saldo de retorno previsto 15% acima do saldo de 2025. */
export const RETURN_FORECAST_UPLIFT = 0.15;

/** Hora limite (inclusive) do fluxo de retorno na segunda-feira. */
export const RETURN_CUTOFF_HOUR = 10;
/** Alta temporada: dias normais (segunda a domingo, 24h), sem o retorno de segunda. */
export const ALTA_TEMPORADA_START = "2026-12-21";
export const ALTA_TEMPORADA_END = "2027-01-10";
export function isAltaTemporada(dateISO: string | null | undefined): boolean {
  if (!dateISO) return false;
  return dateISO >= ALTA_TEMPORADA_START && dateISO <= ALTA_TEMPORADA_END;
}
/** Segunda do retorno madruga (só nas semanas de período normal, não na alta temporada). */
export function isReturnMonday(dateISO: string | null | undefined): boolean {
  if (!dateISO) return false;
  return weekdayIndex(dateISO) === 1 && !isAltaTemporada(dateISO);
}
/** Segunda-feira que abre a semana da data. */
export function weekMonday(dateISO: string): string {
  return addDays(dateISO, -((weekdayIndex(dateISO) + 6) % 7));
}


export function serraFlowFor(
  dateISO: string,
  lesteActual: number,
  storedPr410: number | null | undefined,
  storedPr412: number | null | undefined,
  periodLesteActual = 0
): { fluxoPr410: number | null; fluxoPr412: number | null; derived: boolean } {
  const base = isSundayDate(dateISO) ? periodLesteActual : lesteActual;
  if (!base) return { fluxoPr410: 0, fluxoPr412: 0, derived: false };
  return {
    fluxoPr410: Math.round(base * SERRA_FLOW.pr410),
    fluxoPr412: Math.round(base * SERRA_FLOW.pr412),
    derived: true,
  };
}
